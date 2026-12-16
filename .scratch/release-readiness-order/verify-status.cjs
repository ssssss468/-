const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
const { load } = require('./load-server.cjs');
const { getTicketStatusLabel, TICKET_STATUSES } = load('shared/delivery-source/api.interface.ts');
const html = fs.readFileSync('client/public/mobile-delivery-home.html', 'utf8');
const script = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(match => match[1]).find(text => text.includes('function statusLabel('));
const tree = ts.createSourceFile('mobile.js', script, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const declaration = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'statusLabel');
const context = vm.createContext({});
vm.runInContext(declaration.getText(tree), context);
for (const currentNode of [null, 'construction', 'debugging', 'acceptance']) {
  for (const status of TICKET_STATUSES) {
    assert.equal(context.statusLabel({ status, currentNode }), getTicketStatusLabel(status, 'delivery', currentNode), currentNode + '/' + status);
  }
}
console.log(JSON.stringify({ pass: true, compared: TICKET_STATUSES.length * 4, projection: '实际H5状态函数与共同交付状态函数' }));
