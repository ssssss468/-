const fs = require('node:fs');
const assert = require('node:assert/strict');
const { constructionNodeComplete } = require('./validation.cjs');
const source = fs.readFileSync('client/src/delivery/legacy/pages/ticket-detail/ConstructionExecutionPanel.tsx', 'utf8');
const expression = source.match(/const complete = ([\s\S]*?);\s*return \(/)?.[1];
assert.ok(expression, '施工节点判定存在');
const complete = new Function('value', 'doc', 'draft', 'signed', 'constructionMissingItems', 'constructionNodeComplete', 'return ' + expression);
const doc = {
  appointmentAt: '2026-12-16T08:00:00Z',
  requirementsReady: true,
  requirements: [{ key: 'before', label: '施工前现场现状图', min: 1, max: 2, stage: 'execution' }],
  state: { submittedAt: null },
};
const draft = { files: { before: [{ name: '现场.jpg' }, { name: '现场2.jpg' }] } };
assert.equal(complete('execution', doc, draft, true, undefined, constructionNodeComplete), true,
  '施工前影像已上传2张且满足1–2张要求时，节点应立即完成');
console.log('PASS 施工影像填齐即时完成');
