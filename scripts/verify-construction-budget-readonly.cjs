const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const root = path.resolve(__dirname, '..');
const ts = require(root + '/node_modules/typescript');
const loaded = new Map();

function loadSource(file) {
  file = path.resolve(file);
  if (loaded.has(file)) return loaded.get(file).exports;
  const source = new Module(file, module);
  loaded.set(file, source);
  source.paths = Module._nodeModulePaths(root);
  const original = source.require.bind(source);
  source.require = name => name.startsWith('@shared/')
    ? loadSource(root + '/shared/' + name.slice(8) + '.ts')
    : name.startsWith('.')
      ? loadSource(path.resolve(path.dirname(file), name) + '.ts')
      : original(name);
  source._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, file);
  return source.exports;
}

async function main() {
  const environmentFile = process.argv[2];
  const fileToken = process.argv[3];
  if (environmentFile === '--local' && fileToken) {
    const { readBudgetWorkbook } = loadSource(root + '/server/modules/delivery/construction-budget-workbook.ts');
    const result = await readBudgetWorkbook(fs.readFileSync(fileToken), path.basename(fileToken));
    console.log(JSON.stringify({
      fileName: path.basename(fileToken),
      ready: !result.error,
      error: result.error ?? null,
      positiveItems: result.items.length,
    }, null, 2));
    return;
  }
  if (!environmentFile || !/^[a-zA-Z0-9]+$/.test(fileToken ?? '')) {
    throw new Error('Usage: node scripts/verify-construction-budget-readonly.cjs <environment-file> <file-token>');
  }
  require(root + '/node_modules/dotenv').config({ path: environmentFile, quiet: true });
  const appId = process.env.LARK_APP_ID;
  const appSecret = process.env.LARK_APP_SECRET;
  if (!appId || !appSecret) throw new Error('Production application credentials are not available');
  const authentication = await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
    signal: AbortSignal.timeout(20000),
  });
  const authenticated = await authentication.json();
  if (!authentication.ok || authenticated.code !== 0 || !authenticated.tenant_access_token) {
    console.log(JSON.stringify({ appId, authentication: 'failed', code: authenticated.code }, null, 2));
    process.exitCode = 1;
    return;
  }
  const response = await fetch('https://open.feishu.cn/open-apis/drive/v1/files/' + fileToken + '/download', {
    headers: { authorization: 'Bearer ' + authenticated.tenant_access_token },
    signal: AbortSignal.timeout(30000),
  });
  if (response.headers.get('content-type')?.includes('application/json')) {
    const error = await response.json();
    const permissionScopes = (error.error?.permission_violations ?? [])
      .filter(item => item.type === 'scope' && /^[a-z0-9_:]+$/.test(item.subject))
      .map(item => item.subject);
    const messageScopes = String(error.msg ?? '').match(/\b(?:drive|sheets|docx):[a-z_:]+\b/g) ?? [];
    const missingScopes = [...new Set([...permissionScopes, ...messageScopes])];
    console.log(JSON.stringify({
      appId, fileToken, httpStatus: response.status, code: error.code, downloaded: false, missingScopes,
    }, null, 2));
    process.exitCode = 1;
    return;
  }
  if (!response.ok) throw new Error('File download returned HTTP ' + response.status);
  const length = Number(response.headers.get('content-length') ?? 0);
  if (length > 50 * 1024 * 1024) throw new Error('Budget file exceeds 50 MB');
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 50 * 1024 * 1024) throw new Error('Budget file exceeds 50 MB');
    chunks.push(chunk);
  }
  const { readBudgetWorkbook } = loadSource(root + '/server/modules/delivery/construction-budget-workbook.ts');
  const result = await readBudgetWorkbook(Buffer.concat(chunks), fileToken);
  console.log(JSON.stringify({
    appId,
    fileToken,
    downloaded: true,
    bytes: size,
    ready: !result.error,
    error: result.error ?? null,
    positiveItems: result.items.length,
  }, null, 2));
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Read-only budget verification failed');
  process.exitCode = 1;
});
