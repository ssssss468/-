const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const cli = 'C:/Users/AZP-G0568/.workbuddy/binaries/node/cli-connector-packages/node_modules/@larksuite/cli/bin/lark-cli.exe';
const response = JSON.parse(execFileSync(cli, ['apps', '+log-list', '--app-id', 'app_17jva2s4uvj',
  '--level', 'ERROR', '--since', '15m', '--page-size', '5'], { encoding: 'utf8', windowsHide: true }));
const content = JSON.stringify(response.data ?? {});
const result = {
  at: new Date().toISOString(), ok: response.ok, dataKeys: Object.keys(response.data ?? {}),
  gridBootstrapFailureFound: /UnknownDependenciesException|Nest can't resolve dependencies|Cannot find module|Cannot resolve dependency/.test(content),
  gridCreationFailureFound: /GridAssociationCreateService|GridAssociationCreateController/.test(content),
  rawLogOutput: false,
};
fs.writeFileSync(__dirname + '/runtime-log-check.json', JSON.stringify(result, null, 2));
console.log(result);
