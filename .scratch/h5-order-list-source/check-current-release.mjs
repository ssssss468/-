import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const cli='C:/Users/AZP-G0568/.workbuddy/binaries/node/cli-connector-packages/node_modules/@larksuite/cli/bin/lark-cli.exe';
const latest=JSON.parse(execFileSync(cli,['apps','+release-list','--app-id','app_17jva2s4uvj','--as','user','--jq','.data.releases'],{encoding:'utf8',windowsHide:true})).find(r=>r.status==='finished');
if(!latest)throw Error('No finished release');
const release=JSON.parse(execFileSync(cli,['apps','+release-get','--app-id','app_17jva2s4uvj','--release-id',latest.release_id,'--as','user','--jq','.data'],{encoding:'utf8',windowsHide:true}));
const paths=['client/public/mobile-delivery-home.html','client/src/delivery/DeliveryOrdersPage.tsx',
 'client/src/delivery/legacy/pages/m/MyWorkPage.tsx','client/src/delivery/legacy/pages/m/ReviewScenesPage.tsx',
 'server/modules/delivery/legacy/modules/ticket/mobile-work.controller.ts',
 'server/modules/delivery/legacy/modules/ticket/ticket.controller.ts',
 'server/modules/delivery/legacy/modules/ticket/ticket-support.service.ts',
 'server/modules/delivery/legacy/modules/ticket/delivery-fields.controller.ts',
 'shared/delivery-source/api.interface.ts','tests/mobile-work-summary.test.cjs'];
execFileSync('git',['diff','--quiet','344e8b9',release.commit_id,'--',...paths],{windowsHide:true});
if(release.error_logs?.length)throw Error('Release errors');
await import('./readback-final.mjs');
const record={at:new Date().toISOString(),release,featureSourcesMatch:true,comparedPaths:paths,readback:'production-final-readback.json'};
await fs.writeFile(new URL('./current-release-check.json',import.meta.url),JSON.stringify(record,null,2));
console.log({release:release.release_id,commit:release.commit_id,status:release.status,featureSourcesMatch:true});
