const fs = require('node:fs');
const assert = require('node:assert/strict');

const cookies = JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json', 'utf8'));
const headers = {
  cookie: cookies.map(cookie => `${cookie.name}=${cookie.value}`).join('; '),
  'x-suda-csrf-token': cookies.find(cookie => cookie.name === 'suda-csrf-token')?.value ?? '',
};
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const ticketId = '0e25751b-0f74-4dee-ab37-b9ce727b37b9';

async function get(path) {
  const response = await fetch(new URL(base + path), {
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(25000),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = null; }
  return { path, status: response.status, ok: response.ok, json, text: json ? undefined : text.slice(0, 300) };
}

(async () => {
  const fields = await get(`/api/delivery-migrated/delivery/tickets/${ticketId}/fields`);
  const mobile = await get(`/api/delivery-migrated/mobile-work/${ticketId}`);
  const provider = await get(`/api/delivery-migrated/provider-assignment/${ticketId}/details`);
  const association = await get(`/api/delivery-migrated/project-association/${ticketId}/ticket`);
  console.log({ fields: fields.status, mobile: mobile.status, provider: provider.status, association: association.status });
  const storedAddress = fields.json?.values?.serviceAddress ?? null;
  assert.equal(fields.status, 200);
  assert.equal(typeof storedAddress, 'string');
  assert.ok(storedAddress.length > 0);
  assert.equal(provider.status, 200);
  assert.equal(provider.json?.document?.values?.serviceAddress, storedAddress);
  const result = {
    at: new Date().toISOString(),
    ticketId,
    ticketNo: fields.json?.ticketNo ?? null,
    storedServiceAddress: storedAddress,
    derivedFields: {
      province: fields.json?.values?.province ?? null,
      city: fields.json?.values?.city ?? null,
      district: fields.json?.values?.district ?? null,
      town: fields.json?.values?.town ?? null,
      longitude: fields.json?.values?.longitude ?? null,
      latitude: fields.json?.values?.latitude ?? null,
    },
    mobile: {
      status: mobile.status,
      serviceAddress: mobile.json?.serviceAddress ?? null,
      summaryMatchesDetail: mobile.json?.serviceAddress === storedAddress,
      applicable: mobile.status === 200,
      reason: mobile.status === 200 ? null : (mobile.json?.message ?? mobile.text ?? 'not applicable'),
    },
    provider: {
      status: provider.status,
      serviceAddress: provider.json?.document?.values?.serviceAddress ?? null,
      matchesStored: provider.json?.document?.values?.serviceAddress === storedAddress,
    },
    projectAssociation: {
      status: association.status,
      serviceAddress: association.json?.serviceAddress ?? null,
      applicable: association.status === 200,
      reason: association.status === 200 ? null : (association.json?.message ?? association.text ?? 'not applicable'),
    },
    writes: 0,
  };
  fs.writeFileSync(__dirname + '/production-readonly.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
})().catch(error => {
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
});
