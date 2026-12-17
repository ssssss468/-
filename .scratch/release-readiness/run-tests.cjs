const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const mode = process.argv[2] || 'baseline';
const root = path.resolve(__dirname, '../..');
const folder = path.join(__dirname, 'results', mode);
fs.mkdirSync(folder, { recursive: true });
const tests = fs.readdirSync(path.join(root, 'tests')).filter(name => name.endsWith('.test.cjs'));
const results = [];
let cursor = 0;
async function worker() {
  while (cursor < tests.length) {
    const file = tests[cursor++];
    const result = await new Promise(resolve => {
      const child = spawn(process.execPath, ['--test', path.join('tests', file)], { cwd: root, windowsHide: true });
      let output = '';
      const timer = setTimeout(() => child.kill(), 180000);
      child.stdout.on('data', data => { output += data; });
      child.stderr.on('data', data => { output += data; });
      child.on('error', error => { output += error.message; });
      child.on('close', code => {
        clearTimeout(timer);
        fs.writeFileSync(path.join(folder, file + '.log'), output);
        resolve({ file, passed: code === 0, code, summary: output.split('\n').filter(line => /# (tests|pass|fail)|not ok|Error:/.test(line)).slice(-10) });
      });
    });
    results.push(result);
    console.log((result.passed ? 'PASS ' : 'FAIL ') + file);
  }
}
Promise.all(Array.from({ length: 4 }, worker)).then(() => {
  const report = { at: new Date().toISOString(), total: results.length, passed: results.filter(result => result.passed).length, results };
  fs.writeFileSync(path.join(folder, 'test-results.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ total: report.total, passed: report.passed, failed: report.total - report.passed }));
  process.exitCode = report.passed === report.total ? 0 : 1;
});
