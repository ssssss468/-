const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = __dirname;
const stage = process.argv[2] || 'before';
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const saved = JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8').replace(/^\uFEFF/,''));
const cookies = Array.isArray(saved) ? saved : saved.cookies;
const headers = {
  cookie: cookies.map(c => c.name + '=' + c.value).join('; '),
  'x-suda-csrf-token': cookies.find(c => c.name === 'suda-csrf-token')?.value || '',
};
async function read(route) {
  const response = await fetch(base + '/api/delivery-migrated' + route, {headers, signal: AbortSignal.timeout(45000)});
  assert.equal(response.status, 200, route);
  return response.json();
}
(async () => {
  const [context, list] = await Promise.all([
    read('/mobile-work/context'),
    read('/tickets?ticketType=delivery&page=1&pageSize=100'),
  ]);
  const sample = list.items.find(row => row.ticketNo === 'SC-202612-064');
  assert(sample, '064 demonstration order available');
  const [work, construction, debugging] = await Promise.all([
    read('/mobile-work/' + sample.id),
    read('/construction/tickets/' + sample.id),
    read('/debugging/tickets/' + sample.id),
  ]);
  const result = {
    at: new Date().toISOString(), stage, management: !!context.canManage,
    total: list.total, loaded: list.items.length, sample: {id:sample.id, ticketNo:sample.ticketNo},
    tasks: work.tasks.map(t => t.id),
    construction: {revision:construction.revision,status:construction.status,currentNode:construction.currentNode},
    debugging: {revision:debugging.revision,status:debugging.status,currentNode:debugging.currentNode},
    businessWrites: 0, notifications: 0, realPhone: false,
  };
  if (stage === 'after') {
    const release = JSON.parse(fs.readFileSync(path.join(root, 'release.json'),'utf8').replace(/^\uFEFF/,'')).data;
    assert.equal(release.status,'finished');
    assert.deepEqual(release.error_logs,[]);
    result.releaseId = release.release_id;
    result.commit = release.commit_id;
    const response = await fetch(base + '/delivery/m/work/' + sample.id + '?category=debugging&task=debugging', {headers, signal:AbortSignal.timeout(45000)});
    assert.equal(response.status, 200);
    const html = await response.text();
    const assets = [];
    for (const match of html.matchAll(/<script[^>]*src=["']([^"']+\.js)["']/g)) {
      const url = new URL(match[1],base + '/delivery/m');
      if (!url.pathname.includes(release.commit_id)) continue;
      const resource = await fetch(url,{headers,signal:AbortSignal.timeout(45000)});
      assert.equal(resource.status,200);
      const text = await resource.text();
      assets.push({
        status:resource.status,
        matchingCommit:true,
        simplifiedConstructionNotice:text.includes('当前为施工环节，调试待施工完成后办理。'),
        oldDebuggingTutorial:text.includes('资料节点按填写完整性实时更新'),
        customerEvaluationKept:text.includes('查看调试客户评价'),
      });
    }
    assert(assets.some(a => a.simplifiedConstructionNotice && !a.oldDebuggingTutorial && a.customerEvaluationKept));
    result.assets = assets;
    const before = JSON.parse(fs.readFileSync(path.join(root,'results/production-before.json'),'utf8'));
    result.sameConstructionRevision = construction.revision === before.construction.revision;
    result.sameDebuggingRevision = debugging.revision === before.debugging.revision;
  }
  fs.writeFileSync(path.join(root, 'results/production-' + stage + '.json'), JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
