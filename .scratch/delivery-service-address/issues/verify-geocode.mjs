/* 01 号票验收：服务地址正向识别脚本验证（真实高德 API）。 */
const key = process.env.AMAP_WEB_SERVICE_KEY;
if (!key) { console.error('AMAP_WEB_SERVICE_KEY not set'); process.exit(1); }

const first = (v) => (Array.isArray(v) ? String(v[0] ?? '') : String(v ?? ''));
const municipalityCity = (province, city) => city || province;

async function geocode(address) {
  const response = await fetch('https://restapi.amap.com/v3/geocode/geo?' + new URLSearchParams({ key, address, output: 'JSON' }), { signal: AbortSignal.timeout(12000) });
  return response.json();
}
async function poi(address) {
  const response = await fetch('https://restapi.amap.com/v3/place/text?' + new URLSearchParams({ key, keywords: address.trim(), offset: '10', page: '1', extensions: 'base' }), { signal: AbortSignal.timeout(12000) });
  return response.json();
}

const COARSE = ['区县', '街道', '乡镇', '区', '县', '村庄'];

async function resolve(address) {
  console.log('\n=== ' + address + ' ===');
  const data = await geocode(address);
  if (data.status !== '1') { console.log('FAIL: amap error ' + data.infocode); return; }
  const g = (data.geocodes ?? [])[0];
  if (!g) { console.log('FAIL: 未能识别该地址，请补充城市、区县或镇街后重试'); return; }
  const province = first(g.province), city = municipalityCity(province, first(g.city)),
    district = first(g.district), town = first(g.township);
  const [lng, lat] = String(g.location ?? '').split(',').map(Number);
  if (!province || !city || !district || !Number.isFinite(lng) || !Number.isFinite(lat)) {
    console.log('FAIL: 该地址未能识别完整省市区或坐标'); return;
  }
  const level = first(g.level);
  if (COARSE.includes(level)) { console.log('FAIL: 定位过粗（仅识别到' + level + '）'); return; }
  console.log('OK: ' + [province, city, district, town].filter(Boolean).join('/') + ' @ ' + lng + ',' + lat + ' level=' + level);
  console.log('    formatted: ' + first(g.formatted_address));
  const p = await poi(address);
  if (p.status !== '1') return;
  const pois = p.pois ?? [];
  const regions = new Set(pois.map((poi) => [poi.pname, poi.cityname, poi.adname].filter(Boolean).join('|')));
  console.log('    poi candidates=' + pois.length + ' regions=' + regions.size + (pois.length >= 2 && regions.size > 1 ? ' → 同名歧义拦截' : ' → 无歧义'));
}

(async () => {
  await resolve('广东省深圳市南山区粤海街道软件园');
  await resolve('深圳市南山区科技园');
  await resolve('北京市朝阳区大屯路东金泉广场');
  await resolve('上海市人民广场');
  await resolve('南山区');           // 期望：定位过粗拦截
  await resolve('不存在的地址xyz');  // 期望：识别失败拦截
})();
