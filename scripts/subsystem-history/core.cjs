const { createHash } = require('node:crypto');

const VERSION = 1;
const NUMBER_FIELD = '子系统编号';
const SYSTEM_FIELD = '软件系统';
const MUTABLE_FIELDS = new Set([NUMBER_FIELD, SYSTEM_FIELD]);
const NUMBER_PATTERN = /^SYS-\d{6}-\d{6,}$/;
const SYSTEMS = ['停车收费系统', '车位引导系统', '路边停车系统', '人行门禁系统'];
const SOFTWARE_SYSTEM = new Map([
  ...['智汇云', 'ACMS', '智泊云', 'MQTT', 'MQTT/嵌入式', '充电平台', '汇泽云', '通通系统',
    '定制固件三方系统', '定制固定三方系统', 'TCP对接', 'TCP对接三方系统', 'SDK对接', 'SDK对接三方系统']
    .map(name => [name, SYSTEMS[0]]),
  ...['MPGS', 'PGS-SCS', 'PGS', 'P600', 'P500'].map(name => [name, SYSTEMS[1]]),
  ...['RPMS', '全域管理平台', '城市诱导', '城市诱导系统'].map(name => [name, SYSTEMS[2]]),
  ...['门禁系统', '本地门禁', '门禁系统/本地门禁', '云门禁'].map(name => [name, SYSTEMS[3]]),
].map(([name, system]) => [normalizeSoftware(name), system]));

function normalizeSoftware(value) {
  return String(value ?? '').trim().replace(/\s+/g, '').toUpperCase();
}
function text(value) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join('');
  if (typeof value === 'object') return text(value.text ?? value.name ?? value.value);
  return '';
}
function links(value) {
  if (value && !Array.isArray(value) && typeof value === 'object')
    return links(value.link_record_ids ?? value.record_ids);
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    if (typeof item === 'string') return /^rec[a-zA-Z0-9]+$/.test(item) ? [item] : [];
    if (!item || typeof item !== 'object') return [];
    if (item.record_ids) return links(item.record_ids);
    const id = item.record_id ?? item.id;
    return typeof id === 'string' && /^rec[a-zA-Z0-9]+$/.test(id) ? [id] : [];
  });
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.keys(value).sort().filter(key => value[key] !== undefined)
      .map(key => [key, canonical(value[key])]));
  return value;
}
function digest(value) {
  return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
}
function protectedFingerprint(row) {
  return digest(Object.fromEntries(Object.entries(row.fields).filter(([key]) => !MUTABLE_FIELDS.has(key))));
}
function values(row) {
  return {
    [NUMBER_FIELD]: text(row.fields[NUMBER_FIELD]).trim(),
    [SYSTEM_FIELD]: text(row.fields[SYSTEM_FIELD]).trim(),
  };
}
function inferSoftwareSystem(software) {
  return SOFTWARE_SYSTEM.get(normalizeSoftware(software)) ?? null;
}
function validateRow(row) {
  if (!row || !/^rec[a-zA-Z0-9]+$/.test(row.record_id ?? '') ||
    !row.fields || typeof row.fields !== 'object' || Array.isArray(row.fields))
    throw Error('档案格式无效，未执行写入');
}
function assertSource(source) {
  if (source?.base !== 'BmOzb7BCTaqLOosyCTecMi2Enkh' || source?.table !== 'tbloAMJfYOKuXrxI')
    throw Error('历史计划来源不是正式艾服务子系统档案');
}
async function collectSnapshot(adapter, source, now = () => new Date().toISOString()) {
  assertSource(source);
  const records = [], seenIds = new Set(), seenCursors = new Set(), pageCounts = [];
  let cursor, advertisedTotal;
  for (;;) {
    const page = await adapter.listPage(cursor);
    if (!Array.isArray(page?.items)) throw Error('分页结果缺少档案数组');
    if (page.total !== undefined) {
      if (!Number.isSafeInteger(page.total) || page.total < 0) throw Error('上游总数无效');
      if (advertisedTotal !== undefined && advertisedTotal !== page.total)
        throw Error('扫描期间正式总数变化，请重新生成预览');
      advertisedTotal = page.total;
    }
    pageCounts.push(page.items.length);
    for (const row of page.items) {
      validateRow(row);
      if (row.fields['演示数据'] === true) throw Error('正式扫描混入演示记录');
      if (seenIds.has(row.record_id)) throw Error('分页存在重复原标识，预览不完整');
      seenIds.add(row.record_id);
      records.push(structuredClone(row));
    }
    if (!page.hasMore) break;
    if (!page.nextCursor || seenCursors.has(page.nextCursor))
      throw Error('分页游标缺失或重复，预览不完整');
    if (!page.items.length) throw Error('上游空页仍声称存在下一页');
    seenCursors.add(page.nextCursor);
    cursor = page.nextCursor;
  }
  if (advertisedTotal !== undefined && advertisedTotal !== records.length)
    throw Error('扫描数量与上游总数不一致，拒绝生成迁移计划');
  records.sort((a, b) => a.record_id.localeCompare(b.record_id));
  return {
    version: VERSION, source: structuredClone(source), at: now(), complete: true,
    pages: pageCounts.length, pageCounts, advertisedTotal: advertisedTotal ?? null,
    uniqueRecordIds: seenIds.size, total: records.length, records,
  };
}
function buildPlan(snapshot, now = () => new Date().toISOString()) {
  assertSource(snapshot?.source);
  if (snapshot.version !== VERSION || !snapshot.complete || !Array.isArray(snapshot.records) ||
    snapshot.total !== snapshot.records.length || snapshot.uniqueRecordIds !== snapshot.total)
    throw Error('快照未完成唯一ID和总数校验');
  const seenIds = new Set(), numberOwners = new Map();
  for (const row of snapshot.records) {
    validateRow(row);
    if (seenIds.has(row.record_id)) throw Error('快照存在重复原标识');
    seenIds.add(row.record_id);
    const number = values(row)[NUMBER_FIELD];
    if (number) numberOwners.set(number, [...(numberOwners.get(number) ?? []), row.record_id]);
  }
  const entries = snapshot.records.map(row => {
    const current = values(row), projects = links(row.fields['所属项目']);
    const inferred = inferSoftwareSystem(text(row.fields['软件类型']));
    const issues = [], warnings = [];
    if (row.fields['演示数据'] === true) issues.push('演示记录不在正式整理范围');
    if (projects.length !== 1) issues.push(projects.length ? '所属项目不唯一' : '缺少所属项目');
    if (!text(row.fields['软件类型']).trim()) issues.push('软件类型为空');
    else if (!inferred) issues.push('软件类型未知或别名未确认');
    if (current[SYSTEM_FIELD] && !SYSTEMS.includes(current[SYSTEM_FIELD])) issues.push('现有软件系统未知');
    else if (inferred && current[SYSTEM_FIELD] && current[SYSTEM_FIELD] !== inferred) issues.push('现有软件系统与明确软件类型矛盾');
    if (current[NUMBER_FIELD] && !NUMBER_PATTERN.test(current[NUMBER_FIELD])) issues.push('现有编号格式不合法');
    if (current[NUMBER_FIELD] && numberOwners.get(current[NUMBER_FIELD]).length > 1) issues.push('现有编号重复');
    const tags = row.fields['解决方案标签'];
    if (Array.isArray(tags) && tags.length > 1) warnings.push('历史多方案原值保留，单选转换需另行核对');
    if (!text(tags)) warnings.push('解决方案为空，保留空值且不影响模板');
    const allocateNumber = !current[NUMBER_FIELD];
    const targetSystem = current[SYSTEM_FIELD] || inferred || '';
    const patch = targetSystem !== current[SYSTEM_FIELD] ? { [SYSTEM_FIELD]: targetSystem } : {};
    return {
      recordId: row.record_id, before: structuredClone(row),
      protectedFingerprint: protectedFingerprint(row), current,
      allocateNumber, patch, inferredSoftwareSystem: inferred,
      status: issues.length ? 'exception' : allocateNumber || Object.keys(patch).length ? 'ready' : 'unchanged',
      issues, warnings,
    };
  });
  const plan = {
    version: VERSION, source: structuredClone(snapshot.source), at: now(),
    snapshotAt: snapshot.at, snapshotDigest: digest(snapshot.records),
    total: snapshot.total, pages: snapshot.pages, uniqueRecordIds: snapshot.uniqueRecordIds,
    entries,
    summary: { ready: 0, unchanged: 0, exception: 0, historicalMultipleSolutions: 0 },
    notes: ['预览不分配流水，正式执行时与创建服务共用持久化分配器。', '只允许补子系统编号和软件系统，不改原名称、方案、编码、有效期和关联。'],
  };
  for (const entry of entries) {
    plan.summary[entry.status]++;
    if (entry.warnings.some(warning => warning.startsWith('历史多方案'))) plan.summary.historicalMultipleSolutions++;
  }
  plan.planId = digest({ source: plan.source, snapshotDigest: plan.snapshotDigest, entries });
  return plan;
}
function validatePlan(plan) {
  assertSource(plan?.source);
  if (plan.version !== VERSION || !Array.isArray(plan.entries) || plan.total !== plan.entries.length)
    throw Error('历史计划结构无效');
  const expected = digest({ source: plan.source, snapshotDigest: plan.snapshotDigest, entries: plan.entries });
  if (plan.planId !== expected) throw Error('计划内容已改变，请重新生成并核对');
  const seen = new Set();
  for (const entry of plan.entries) {
    validateRow(entry.before);
    if (entry.recordId !== entry.before.record_id || seen.has(entry.recordId)) throw Error('计划原标识重复或不一致');
    seen.add(entry.recordId);
    if (entry.protectedFingerprint !== protectedFingerprint(entry.before)) throw Error('保护字段摘要不匹配');
    for (const key of Object.keys(entry.patch)) if (!MUTABLE_FIELDS.has(key)) throw Error('计划包含范围外修改');
  }
}
function monthInShanghai(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit' })
    .format(date).replace('-', '');
}
function matches(row, entry, target) {
  return row?.record_id === entry.recordId && protectedFingerprint(row) === entry.protectedFingerprint &&
    Object.entries(target).every(([key, value]) => values(row)[key] === value);
}
function summary(journal) {
  const result = {};
  for (const entry of Object.values(journal.records))
    result[entry.status] = (result[entry.status] ?? 0) + 1;
  return result;
}
async function executePlan(adapter, plan, options = {}) {
  if (adapter.getRecords && adapter.patchRecords && adapter.reserveNumbers)
    return executePlanBatched(adapter, plan, options);
  validatePlan(plan);
  const now = options.now ?? (() => new Date().toISOString());
  const journal = options.journal ? structuredClone(options.journal) :
    { version: VERSION, planId: plan.planId, source: structuredClone(plan.source), startedAt: now(), records: {} };
  if (journal.version !== VERSION || journal.planId !== plan.planId) throw Error('断点记录不属于本计划');
  const persist = async () => {
    journal.updatedAt = now();
    journal.summary = summary(journal);
    if (options.saveJournal) await options.saveJournal(structuredClone(journal));
  };
  for (const entry of plan.entries) {
    if (entry.status !== 'ready') {
      journal.records[entry.recordId] ??= { status: entry.status, issues: entry.issues, at: now() };
      continue;
    }
    let state = journal.records[entry.recordId];
    if (state?.status === 'restored') continue;
    let row;
    try { row = await adapter.getRecord(entry.recordId); }
    catch (error) {
      journal.records[entry.recordId] = { ...state, status: 'read-failed', error: error.message, at: now() };
      await persist();
      continue;
    }
    if (state?.target && matches(row, entry, state.target)) {
      state.status = state.status === 'written' ? 'written' : 'recovered';
      state.at = now();
      await persist();
      continue;
    }
    if (!matches(row, entry, entry.current)) {
      journal.records[entry.recordId] = { ...state, status: 'conflict', error: '当前原值或保护字段已改变，未覆盖', at: now() };
      await persist();
      continue;
    }
    const target = { ...entry.current, ...entry.patch };
    if (entry.allocateNumber) {
      if (!adapter.reserveNumber) throw Error('执行必须接入创建服务共用的持久化编号分配器');
      try {
        target[NUMBER_FIELD] = state?.target?.[NUMBER_FIELD] ?? await adapter.reserveNumber({
          requestKey: 'subsystem-history:' + entry.recordId,
          recordId: entry.recordId, month: options.month ?? monthInShanghai(),
        });
        if (!NUMBER_PATTERN.test(target[NUMBER_FIELD])) throw Error('编号分配器返回非法编号');
      } catch (error) {
        journal.records[entry.recordId] = { ...state, status: 'allocation-failed', error: error.message, at: now() };
        await persist();
        continue;
      }
    }
    state = { status: 'pending-write', target, before: entry.current, protectedFingerprint: entry.protectedFingerprint, at: now() };
    journal.records[entry.recordId] = state;
    await persist();
    const patch = Object.fromEntries(Object.entries(target).filter(([key, value]) => value !== entry.current[key]));
    try {
      // Re-read after number allocation. Base does not provide an atomic conditional field update.
      const latest = await adapter.getRecord(entry.recordId);
      if (!matches(latest, entry, entry.current)) {
        state.status = 'conflict';
        state.error = '分配编号后档案发生变化，未写入';
        await persist();
        continue;
      }
      await adapter.patchRecord(entry.recordId, patch, {
        expected: structuredClone(entry.before), target, requestKey: 'subsystem-history:' + entry.recordId,
      });
      const after = await adapter.getRecord(entry.recordId);
      if (!matches(after, entry, target)) throw Error('写后回读不一致');
      state.status = 'written';
      state.afterDigest = digest(after.fields);
      state.at = now();
      await persist();
    } catch (error) {
      let after;
      try { after = await adapter.getRecord(entry.recordId); } catch { /* persist uncertainty below */ }
      if (after && matches(after, entry, target)) {
        state.status = 'recovered';
        state.error = error.message;
      } else if (after && matches(after, entry, entry.current)) {
        state.status = 'retryable';
        state.error = error.message;
      } else {
        state.status = after ? 'conflict-after-write' : 'uncertain';
        state.error = error.message;
        await persist();
        if (options.stopOnUncertain !== false) break;
      }
      state.at = now();
      await persist();
    }
  }
  await persist();
  return journal;
}
async function executePlanBatched(adapter, plan, options = {}) {
  validatePlan(plan);
  const now = options.now ?? (() => new Date().toISOString());
  const journal = options.journal ? structuredClone(options.journal) :
    { version: VERSION, planId: plan.planId, source: structuredClone(plan.source), startedAt: now(), records: {} };
  if (journal.version !== VERSION || journal.planId !== plan.planId) throw Error('断点记录不属于本计划');
  const persist = async () => {
    journal.updatedAt = now();
    journal.summary = summary(journal);
    if (options.saveJournal) await options.saveJournal(structuredClone(journal));
  };
  const eligible = [];
  for (const entry of plan.entries) {
    if (entry.status !== 'ready')
      journal.records[entry.recordId] ??= { status: entry.status, issues: entry.issues, at: now() };
    else if (journal.records[entry.recordId]?.status !== 'restored') eligible.push(entry);
  }
  const batchSize = Math.min(100, Math.max(1, options.batchSize ?? 100));
  let stopped = false;
  for (let offset = 0; offset < eligible.length && !stopped; offset += batchSize) {
    const batch = eligible.slice(offset, offset + batchSize);
    const ids = batch.map(entry => entry.recordId);
    let current;
    try { current = new Map((await adapter.getRecords(ids)).map(row => [row.record_id, row])); }
    catch (error) {
      for (const entry of batch)
        journal.records[entry.recordId] = { ...journal.records[entry.recordId], status: 'read-failed', error: error.message, at: now() };
      await persist();
      continue;
    }
    const candidates = [];
    for (const entry of batch) {
      const state = journal.records[entry.recordId], row = current.get(entry.recordId);
      if (state?.target && matches(row, entry, state.target)) {
        state.status = state.status === 'written' ? 'written' : 'recovered';
        state.at = now();
      } else if (!matches(row, entry, entry.current)) {
        journal.records[entry.recordId] = { ...state, status: 'conflict', error: '当前原值或保护字段已改变，未覆盖', at: now() };
      } else candidates.push(entry);
    }
    const allocate = candidates.filter(entry => entry.allocateNumber && !journal.records[entry.recordId]?.target?.[NUMBER_FIELD]);
    let numbers = new Map();
    if (allocate.length) {
      try {
        const reservations = await adapter.reserveNumbers(allocate.map(entry => ({
          recordId: entry.recordId, requestKey: 'subsystem-history:' + entry.recordId,
          month: options.month ?? monthInShanghai(),
        })));
        numbers = reservations instanceof Map ? reservations : new Map(reservations.map(item => [item.recordId, item.number]));
      } catch (error) {
        for (const entry of allocate)
          journal.records[entry.recordId] = { ...journal.records[entry.recordId], status: 'allocation-failed', error: error.message, at: now() };
      }
    }
    const prepared = [];
    for (const entry of candidates) {
      const oldState = journal.records[entry.recordId];
      const target = { ...entry.current, ...entry.patch };
      if (entry.allocateNumber) {
        target[NUMBER_FIELD] = oldState?.target?.[NUMBER_FIELD] ?? numbers.get(entry.recordId);
        if (!NUMBER_PATTERN.test(target[NUMBER_FIELD] ?? '')) {
          journal.records[entry.recordId] = { ...oldState, status: 'allocation-failed', error: oldState?.error ?? '共享编号预留未返回合法编号', at: now() };
          continue;
        }
      }
      prepared.push({ entry, target });
    }
    if (!prepared.length) { await persist(); continue; }
    // Number reservation and update are separated by a fresh read to protect the planned values.
    let latest;
    try { latest = new Map((await adapter.getRecords(prepared.map(item => item.entry.recordId))).map(row => [row.record_id, row])); }
    catch (error) {
      for (const { entry, target } of prepared)
        journal.records[entry.recordId] = { status: 'read-failed', target, before: entry.current, error: error.message, at: now() };
      await persist();
      continue;
    }
    const writes = [];
    for (const { entry, target } of prepared) {
      if (!matches(latest.get(entry.recordId), entry, entry.current)) {
        journal.records[entry.recordId] = { ...journal.records[entry.recordId], status: 'conflict', target, error: '分配编号后档案变化，未写入', at: now() };
        continue;
      }
      journal.records[entry.recordId] = {
        status: 'pending-write', target, before: entry.current,
        protectedFingerprint: entry.protectedFingerprint, at: now(),
      };
      writes.push({
        recordId: entry.recordId,
        fields: Object.fromEntries(Object.entries(target).filter(([key, value]) => value !== entry.current[key])),
        expected: structuredClone(entry.before),
      });
    }
    await persist();
    if (!writes.length) continue;
    let writeError;
    try { await adapter.patchRecords(writes); } catch (error) { writeError = error; }
    let after;
    try { after = new Map((await adapter.getRecords(writes.map(item => item.recordId))).map(row => [row.record_id, row])); }
    catch (error) {
      for (const write of writes) {
        journal.records[write.recordId].status = 'uncertain';
        journal.records[write.recordId].error = '写后回读失败：' + error.message;
      }
      await persist();
      if (options.stopOnUncertain !== false) stopped = true;
      continue;
    }
    for (const write of writes) {
      const entry = batch.find(item => item.recordId === write.recordId);
      const state = journal.records[write.recordId], row = after.get(write.recordId);
      if (matches(row, entry, state.target)) {
        state.status = writeError ? 'recovered' : 'written';
        state.afterDigest = digest(row.fields);
      } else if (matches(row, entry, entry.current)) {
        state.status = 'retryable';
        state.error = writeError?.message ?? '批次写入后未见目标值';
      } else {
        state.status = 'conflict-after-write';
        state.error = writeError?.message ?? '写后原值或保护字段改变';
        if (options.stopOnUncertain !== false) stopped = true;
      }
      state.at = now();
    }
    await persist();
    if (options.onBatch) await options.onBatch({
      processed: Math.min(offset + batch.length, eligible.length),
      total: eligible.length, summary: journal.summary,
    });
  }
  await persist();
  return journal;
}
async function restorePlan(adapter, plan, journal, options = {}) {
  validatePlan(plan);
  if (journal?.version !== VERSION || journal.planId !== plan.planId) throw Error('恢复记录不属于本计划');
  const copy = structuredClone(journal), now = options.now ?? (() => new Date().toISOString());
  for (const entry of plan.entries) {
    const state = copy.records[entry.recordId];
    if (!state?.target || !['written', 'recovered', 'restore-retryable'].includes(state.status)) continue;
    const row = await adapter.getRecord(entry.recordId);
    if (state.status === 'restore-retryable' && matches(row, entry, entry.current)) {
      state.status = 'restored';
      state.restore = { status: 'restored', at: now(), recovered: true };
      if (options.saveJournal) await options.saveJournal(structuredClone(copy));
      continue;
    }
    if (!matches(row, entry, state.target)) {
      state.restore = { status: 'conflict', at: now(), error: '当前值与本批写后值不同，未恢复' };
      continue;
    }
    const patch = Object.fromEntries(Object.entries(entry.current).filter(([key, value]) => value !== state.target[key]));
    try {
      await adapter.patchRecord(entry.recordId, patch, { expected: row, restoring: true });
      const after = await adapter.getRecord(entry.recordId);
      if (!matches(after, entry, entry.current)) throw Error('恢复后回读不一致');
      state.status = 'restored';
      state.restore = { status: 'restored', at: now(), changedFields: Object.keys(patch) };
    } catch (error) {
      let after;
      try { after = await adapter.getRecord(entry.recordId); } catch { /* retain retryable checkpoint */ }
      if (after && matches(after, entry, entry.current)) {
        state.status = 'restored';
        state.restore = { status: 'restored', at: now(), recovered: true, error: error.message };
      } else {
        state.status = 'restore-retryable';
        state.restore = { status: 'failed', at: now(), error: error.message };
      }
    }
    if (options.saveJournal) await options.saveJournal(structuredClone(copy));
  }
  copy.updatedAt = now();
  copy.summary = summary(copy);
  if (options.saveJournal) await options.saveJournal(structuredClone(copy));
  return copy;
}

module.exports = {
  VERSION, NUMBER_FIELD, SYSTEM_FIELD, NUMBER_PATTERN, SYSTEMS, inferSoftwareSystem,
  text, links, canonical, digest, protectedFingerprint, collectSnapshot, buildPlan,
  validatePlan, executePlan, executePlanBatched, restorePlan, monthInShanghai,
};
