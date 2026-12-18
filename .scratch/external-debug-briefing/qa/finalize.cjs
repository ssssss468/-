const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '../../..');
const reportPath = path.join(__dirname, '../results/02-dom-http.json');
const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
report.sourceHashes = Object.fromEntries([
  'client/src/delivery/DebuggingTransferPage.tsx',
  'server/modules/delivery/legacy/modules/ticket/debugging-transfer.service.ts',
  'server/modules/delivery/debug-task-notification.service.ts',
  'shared/delivery-source/debugging-transfer.ts',
  'tests/debugging-transfer.test.cjs',
  'server/modules/delivery/legacy/modules/ticket/mobile-work.controller.ts',
  'server/modules/delivery/legacy/modules/ticket/mobile-work.info.ts',
  'server/modules/delivery/legacy/modules/ticket/mobile-work.tasks.ts',
].map(file => [file, createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')]));
report.harnessCorrection = 'First run S05 failed because QA adapter imported nonexistent debuggingStateSchema; corrected to actual debuggingState export, then reran all 26 scenarios. No business code/permission change. Final S05 uses the same actual MobileWorkController.detail/mobileTasks/mobileWorkInfo.';
const buildPageHash = JSON.parse(fs.readFileSync(path.join(__dirname, 'build-page-hash.json'), 'utf8').replace(/^\uFEFF/, ''));
const pageHash = report.sourceHashes['client/src/delivery/DebuggingTransferPage.tsx'];
if (buildPageHash.Hash.toLowerCase() !== pageHash) throw new Error('Page source changed after QA bundle build');
report.pageBuildSourceHash = pageHash;
report.pageBuildHashMatchesFinalSource = true;
report.bundleHashes = Object.fromEntries(fs.readdirSync(path.join(__dirname, 'public/assets')).map(file =>
  [file, createHash('sha256').update(fs.readFileSync(path.join(__dirname, 'public/assets', file))).digest('hex')]));
report.readRecoveryInjection = 'S25-S27: one-shot 503 at loopback HTTP GET boundary; successful requests still invoke the same real transfer service. GET/POST delays of 350ms are QA-only to inspect actual busy controls, without changing business service semantics.';
report.upstreamChecks = JSON.parse(fs.readFileSync(path.join(__dirname, '../results/checks.json'), 'utf8'));
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ counts: report.counts, runtimeExceptions: report.runtimeExceptions.length, browser: report.version.product }));
