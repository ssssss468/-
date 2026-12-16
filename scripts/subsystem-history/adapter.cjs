const fs = require('node:fs');
const path = require('node:path');
const {
  NUMBER_FIELD, SYSTEM_FIELD, NUMBER_PATTERN, protectedFingerprint, digest,
} = require('./core.cjs');

const SOURCE = { base: 'BmOzb7BCTaqLOosyCTecMi2Enkh', table: 'tbloAMJfYOKuXrxI' };
const APP_ROOT = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
function validateResponse(response) {
  if (response?.code !== 0 || !response.data)
    throw Error('飞书档案请求失败 ' + String(response?.code ?? 'unknown') + ' ' + String(response?.msg ?? ''));
  return response.data;
}
function readSession(filename) {
  const raw = JSON.parse(fs.readFileSync(filename, 'utf8'));
  const cookies = Array.isArray(raw) ? raw : raw.cookies;
  if (!Array.isArray(cookies)) throw Error('登录会话文件格式无效');
  return {
    cookie: cookies.map(item => item.name + '=' + item.value).join('; '),
    'x-suda-csrf-token': cookies.find(item => item.name === 'suda-csrf-token')?.value ?? '',
    'content-type': 'application/json',
  };
}
function createAdapter(options = {}) {
  require('dotenv').config({
    path: options.envFile ?? path.resolve(process.cwd(), '.env.local'), quiet: true,
  });
  const sdk = require('@larksuiteoapi/node-sdk');
  const client = options.client ?? new sdk.Client({
    appId: process.env.LARK_APP_ID, appSecret: process.env.LARK_APP_SECRET,
    loggerLevel: sdk.LoggerLevel.error,
  });
  const target = { app_token: SOURCE.base, table_id: SOURCE.table };
  let schema;
  async function getSchema() {
    if (schema) return schema;
    const fields = [], cursors = new Set();
    let cursor;
    do {
      const result = validateResponse(await client.bitable.appTableField.list({
        path: target, params: { page_size: 100, page_token: cursor },
      }));
      fields.push(...(result.items ?? []));
      cursor = result.has_more ? result.page_token : undefined;
      if (result.has_more && (!cursor || cursors.has(cursor))) throw Error('字段分页游标无效');
      if (cursor) cursors.add(cursor);
    } while (cursor);
    schema = fields;
    return fields;
  }
  async function getRecords(ids) {
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 100 ||
      ids.some(id => !/^rec[a-zA-Z0-9]+$/.test(id)))
      throw Error('批量回读参数无效');
    const result = validateResponse(await client.bitable.appTableRecord.batchGet({
      path: target, data: { record_ids: ids, automatic_fields: false },
    }));
    if (!Array.isArray(result.records)) throw Error('档案批量回读返回格式无效');
    return result.records;
  }
  async function assertWriteSchema() {
    const fields = await getSchema();
    const number = fields.find(field => field.field_name === NUMBER_FIELD);
    const system = fields.find(field => field.field_name === SYSTEM_FIELD);
    if (number?.type !== 1 || system?.type !== 3) throw Error('正式编号或软件系统字段尚未按契约部署');
  }
  async function reserveNumbers(requests) {
    if (!options.allowWrites) throw Error('只读预览禁止预留编号');
    if (!requests.length || requests.length > 100) throw Error('预留批次必须为1至100条');
    const headers = options.headers ?? readSession(options.sessionFile ??
      'C:/Users/AZP-G0568/.pw-browser/aiservice-session.json');
    const response = await fetch((options.appRoot ?? APP_ROOT) +
      '/api/delivery-migrated/subsystem-management/history/reservations', {
      method: 'POST', headers,
      body: JSON.stringify({ recordIds: requests.map(item => item.recordId) }),
      redirect: 'manual', signal: AbortSignal.timeout(120000),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Error('正式应用编号预留失败 HTTP ' + response.status);
    const numbers = body.numbers ?? body.data?.numbers;
    if (!numbers || typeof numbers !== 'object') throw Error('编号预留接口未返回映射');
    const result = new Map();
    for (const request of requests) {
      const number = numbers[request.recordId];
      if (!NUMBER_PATTERN.test(number ?? '')) throw Error('正式应用编号预留结果缺失或无效');
      result.set(request.recordId, number);
    }
    if (new Set(result.values()).size !== result.size) throw Error('预留结果出现重复编号');
    return result;
  }
  async function patchRecords(writes) {
    if (!options.allowWrites) throw Error('只读预览禁止写入');
    await assertWriteSchema();
    if (!writes.length || writes.length > 100) throw Error('更新批次必须为1至100条');
    const current = new Map((await getRecords(writes.map(item => item.recordId))).map(row => [row.record_id, row]));
    for (const write of writes) {
      if (Object.keys(write.fields).some(field => ![NUMBER_FIELD, SYSTEM_FIELD].includes(field)))
        throw Error('拒绝历史整理范围外字段');
      const row = current.get(write.recordId);
      if (!row || row.fields['演示数据'] === true ||
        protectedFingerprint(row) !== protectedFingerprint(write.expected) ||
        digest(row.fields[NUMBER_FIELD] ?? '') !== digest(write.expected.fields[NUMBER_FIELD] ?? '') ||
        digest(row.fields[SYSTEM_FIELD] ?? '') !== digest(write.expected.fields[SYSTEM_FIELD] ?? ''))
        throw Error('写入前原值变化，整批未写入，请重新核对');
    }
    return validateResponse(await client.bitable.appTableRecord.batchUpdate({
      path: target,
      data: { records: writes.map(write => ({ record_id: write.recordId, fields: write.fields })) },
    }));
  }
  return {
    source: SOURCE, getSchema,
    async listPage(cursor) {
      const fields = await getSchema();
      const result = validateResponse(await client.bitable.appTableRecord.search({
        path: target, params: { page_size: 500, page_token: cursor },
        data: {
          field_names: fields.map(field => field.field_name), automatic_fields: false,
          filter: { conjunction: 'and', conditions: [
            { field_name: '演示数据', operator: 'is', value: ['false'] },
          ] },
        },
      }));
      return { items: result.items, total: result.total, hasMore: result.has_more, nextCursor: result.page_token };
    },
    getRecords,
    async getRecord(id) { return (await getRecords([id]))[0]; },
    reserveNumbers,
    async reserveNumber(request) { return (await reserveNumbers([request])).get(request.recordId); },
    patchRecords,
    async patchRecord(recordId, fields, context) {
      return patchRecords([{ recordId, fields, expected: context.expected }]);
    },
  };
}

module.exports = { SOURCE, APP_ROOT, createAdapter, readSession, validateResponse };
