const fs = require('node:fs');
const path = require('node:path');
const {
  collectSnapshot, buildPlan, validatePlan, executePlan, restorePlan, digest,
} = require('./subsystem-history/core.cjs');
const { SOURCE, createAdapter } = require('./subsystem-history/adapter.cjs');

function argumentsFrom(args) {
  const [command, ...options] = args;
  const values = {};
  for (const item of options) {
    const match = item.match(/^--([a-z-]+)=(.+)$/);
    if (!match) throw Error('参数格式必须为 --name=value');
    values[match[1]] = match[2];
  }
  if (!['preview', 'apply', 'restore'].includes(command))
    throw Error('用法 node scripts/subsystem-history.cjs preview|apply|restore --out-dir=... --plan=... --journal=...');
  return { command, ...values };
}
function readJson(filename) {
  if (!filename) throw Error('缺少计划或断点文件参数');
  return JSON.parse(fs.readFileSync(path.resolve(filename), 'utf8'));
}
function writeJson(filename, value) {
  const absolute = path.resolve(filename), temporary = absolute + '.pending';
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2), { mode: 0o600 });
  for (let attempt = 0; ; attempt++) {
    try { fs.renameSync(temporary, absolute); break; }
    catch (error) {
      if (!['EPERM', 'EACCES', 'EBUSY'].includes(error.code) || attempt >= 19) throw error;
      // Windows scanners/readers can briefly retain the replacement target.
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
}
async function main(args = process.argv.slice(2)) {
  const options = argumentsFrom(args);
  const adapter = createAdapter({
    allowWrites: options.command !== 'preview',
    envFile: options.env,
    sessionFile: options.session,
    appRoot: options['app-root'],
  });
  if (options.command === 'preview') {
    if (!options['out-dir']) throw Error('预览必须指定 --out-dir，保存备份和计划');
    const directory = path.resolve(options['out-dir']);
    const snapshot = await collectSnapshot(adapter, SOURCE);
    const plan = buildPlan(snapshot);
    const schema = await adapter.getSchema();
    writeJson(path.join(directory, 'snapshot.json'), snapshot);
    writeJson(path.join(directory, 'plan.json'), plan);
    writeJson(path.join(directory, 'exceptions.json'), plan.entries
      .filter(entry => entry.status === 'exception')
      .map(entry => ({ recordId: entry.recordId, issues: entry.issues, warnings: entry.warnings })));
    const summary = {
      at: new Date().toISOString(), source: SOURCE, planId: plan.planId,
      complete: snapshot.complete, total: snapshot.total,
      pages: snapshot.pages, pageCounts: snapshot.pageCounts,
      advertisedTotal: snapshot.advertisedTotal, uniqueRecordIds: snapshot.uniqueRecordIds,
      summary: plan.summary, backupDigest: digest(snapshot),
      fieldSchema: schema.map(field => ({ name: field.field_name, type: field.type })),
      businessWrites: 0,
      files: ['snapshot.json', 'plan.json', 'exceptions.json'],
    };
    writeJson(path.join(directory, 'summary.json'), summary);
    console.log(JSON.stringify(summary, null, 2));
    return summary;
  }
  const plan = readJson(options.plan);
  validatePlan(plan);
  if (!options.journal) throw Error('执行必须指定 --journal 保存可恢复断点');
  const journalPath = path.resolve(options.journal);
  const journal = fs.existsSync(journalPath) ? readJson(journalPath) : undefined;
  const settings = {
    journal, saveJournal: async value => writeJson(journalPath, value),
    onBatch: async progress => console.log(JSON.stringify({ at: new Date().toISOString(), progress })),
  };
  const result = options.command === 'restore'
    ? await restorePlan(adapter, plan, journal, settings)
    : await executePlan(adapter, plan, settings);
  console.log(JSON.stringify({
    at: result.updatedAt, command: options.command, planId: result.planId,
    summary: result.summary, journal: journalPath,
    limitation: 'Base无外部原子CAS，使用写前原值复核及写后回读，冲突和不确定结果保留断点。',
  }, null, 2));
  const failed = Object.keys(result.summary ?? {}).some(key =>
    /conflict|failed|uncertain|retryable/.test(key));
  if (failed) process.exitCode = 2;
  return result;
}
if (require.main === module) main().catch(error => {
  console.error(error.message); process.exitCode = 1;
});
module.exports = { argumentsFrom, readJson, writeJson, main };
