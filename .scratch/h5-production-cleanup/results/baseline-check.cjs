const fs = require('node:fs');
const cp = require('node:child_process');
const path = require('node:path');
const source = 'client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel.tsx';
const baseline = cp.execFileSync('git', ['show', 'HEAD:' + source], { encoding: 'utf8' });
const originalRead = fs.readFileSync;
fs.readFileSync = function(file, ...args) {
  if (path.resolve(String(file)) === path.resolve(source)) return baseline;
  return originalRead.call(this, file, ...args);
};
require('../../../scripts/check-task-actions.cjs');
