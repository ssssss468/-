const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: 'D:/workbuddy数据/艾服务开发/aiservice-src/.env.local', quiet: true });
const sdk = require('@larksuiteoapi/node-sdk');
const client = new sdk.Client({ appId: process.env.LARK_APP_ID, appSecret: process.env.LARK_APP_SECRET, loggerLevel: sdk.LoggerLevel.error });
const target = { app_token: 'BmOzb7BCTaqLOosyCTecMi2Enkh', table_id: 'tbloAMJfYOKuXrxI' };
const desired = [
  { field_name: '子系统编号', type: 1 },
  { field_name: '软件系统', type: 3, property: { options: ['停车收费系统', '车位引导系统', '路边停车系统', '人行门禁系统'].map((name, color) => ({ name, color })) } },
];
function checked(result) {
  if (result.code !== 0) throw Error('Base operation failed ' + result.code + ' ' + result.msg);
  return result.data;
}
async function main() {
  const before = checked(await client.bitable.appTableField.list({ path: target, params: { page_size: 100 } }));
  if (before.has_more) throw Error('Unexpected field pagination');
  const fields = before.items.map(item => ({ id: item.field_id, name: item.field_name, type: item.type, options: item.property?.options?.map(option => option.name) }));
  const result = { at: new Date().toISOString(), table: target.table_id, mode: process.argv.includes('--apply') ? 'apply-schema' : 'read-only', fieldsBefore: fields, changes: [], recordsWritten: 0 };
  for (const field of desired) {
    const exists = fields.find(item => item.name === field.field_name);
    if (exists) {
      if (exists.type !== field.type) throw Error('Existing field type conflict for ' + field.field_name);
      if (field.type === 3 && field.property.options.some(option => !exists.options?.includes(option.name))) throw Error('Existing software system options conflict');
      continue;
    }
    if (!process.argv.includes('--apply')) { result.changes.push({ name: field.field_name, planned: true }); continue; }
    try {
      const created = checked(await client.bitable.appTableField.create({ path: target, data: field }));
      result.changes.push({ name: field.field_name, createdId: created.field?.field_id ?? null, created: true });
    } catch (error) {
      result.changes.push({ name: field.field_name, error: error.message });
      fs.writeFileSync(path.join(__dirname, 'schema-preflight.json'), JSON.stringify(result, null, 2));
      throw error;
    }
  }
  const after = checked(await client.bitable.appTableField.list({ path: target, params: { page_size: 100 } }));
  result.fieldsAfter = after.items.map(item => ({ id: item.field_id, name: item.field_name, type: item.type, options: item.property?.options?.map(option => option.name) }));
  fs.writeFileSync(path.join(__dirname, 'schema-preflight.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ mode: result.mode, changes: result.changes, fieldCount: result.fieldsAfter.length, recordsWritten: 0 }));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
