const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const delay = ms => new Promise(r => setTimeout(r, ms));
async function launch() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ais-02-headless-profile-'));
  const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
    '--user-data-dir=' + profile, '--disable-background-networking', 'about:blank',
  ], { windowsHide: true, stdio: 'ignore' });
  let port;
  for (let i = 0; i < 100; i++) {
    try { port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; break; }
    catch { await delay(100); }
  }
  if (!port) throw new Error('headless Edge did not start');
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let seq = 0; const pending = new Map(); const events = [];
  ws.onmessage = e => {
    const msg = JSON.parse(e.data);
    if (msg.id) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) p?.reject(new Error(JSON.stringify(msg.error))); else p?.resolve(msg.result);
    } else events.push(msg);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ': ' + r.exceptionDetails.exception?.description);
    return r.result.value;
  };
  const wait = async (expression, timeout = 8000) => {
    const start = Date.now();
    while (Date.now() - start < timeout) { if (await evaluate('Boolean(' + expression + ')')) return; await delay(50); }
    throw new Error('DOM timeout: ' + expression + '\n' + await evaluate('document.body.innerText'));
  };
  await send('Page.enable'); await send('Runtime.enable');
  return { send, evaluate, wait, events, profile,
    close: async () => { ws.close(); edge.kill(); } };
}
module.exports = { launch };
