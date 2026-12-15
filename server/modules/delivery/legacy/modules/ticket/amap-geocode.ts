import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';

/**
 * 高德正向地理编码：地址文本 → 四级行政区 + GCJ-02 坐标。
 *
 * 校验规则（票 01 验收标准）：
 * - 省市区必须齐全，否则视为识别不完整；
 * - level=兴趣点/门牌号/门址（POI 级）才算定位精确，区县/街道级判定为定位过粗；
 * - 候选 POI 跨省市区分布时判定同名歧义，要求在地址中补充区域词消歧。
 */
export interface ResolvedServiceAddress {
  province: string;
  city: string;
  district: string;
  town: string;
  serviceAddress: string;
  longitude: number;
  latitude: number;
}

const addressKeys = ['serviceAddress', 'province', 'city', 'district', 'town', 'longitude', 'latitude'] as const;
type AddressValues = Omit<ResolvedServiceAddress, 'longitude' | 'latitude'> & {
  longitude: number | null;
  latitude: number | null;
};

export function serviceAddressChanged(before: AddressValues, after: AddressValues): boolean {
  return addressKeys.some(key => before[key] !== after[key]);
}

export function validateAddressSource(source: unknown): asserts source is 'map' | 'text' | undefined {
  if (source !== undefined && source !== 'map' && source !== 'text')
    throw new BadRequestException('地址来源不正确');
}

function validateCoordinates(longitude: unknown, latitude: unknown): { longitude: number; latitude: number } {
  if (typeof longitude !== 'number' || typeof latitude !== 'number' ||
      !Number.isFinite(longitude) || !Number.isFinite(latitude) ||
      Math.abs(longitude) > 180 || Math.abs(latitude) > 90)
    throw new BadRequestException('请选择有效位置');
  return { longitude, latitude };
}

/** map/reverse 与建单、保存使用同一逆解析口径；不正向编码、不移动用户选点。 */
export async function reverseServiceLocation(longitude: number, latitude: number): Promise<ResolvedServiceAddress> {
  validateCoordinates(longitude, latitude);
  const data = await amap('geocode/regeo', { location: longitude + ',' + latitude, extensions: 'base', radius: '100' });
  const info = data.regeocode as {
    formatted_address?: string | string[];
    addressComponent?: { province?: string | string[]; city?: string | string[]; district?: string | string[]; township?: string | string[] };
  } | undefined;
  const component = info?.addressComponent;
  const province = first(component?.province);
  const city = municipalityCity(province, first(component?.city));
  const district = first(component?.district);
  const serviceAddress = first(info?.formatted_address).trim();
  if (!province || !city || !district || !serviceAddress)
    throw new BadRequestException('该位置未能解析完整地址和省市区，请补充地址或重新选点');
  return { longitude, latitude, province, city, district, town: first(component?.township), serviceAddress };
}

/** 来源只是校验分流；所有地址仍由服务端重新核验。 */
export async function validateServiceAddress(values: AddressValues, source?: 'map' | 'text'): Promise<void> {
  validateAddressSource(source);
  const { longitude, latitude } = validateCoordinates(values.longitude, values.latitude);
  if (!values.serviceAddress.trim()) throw new BadRequestException('请填写服务地址');
  if (source === 'map') {
    const resolved = await reverseServiceLocation(longitude, latitude);
    if ((['province', 'city', 'district', 'town'] as const).some(key =>
      resolved[key] !== values[key]))
      throw new BadRequestException('所选坐标与行政区不一致，请重新选点确认');
    if (resolved.serviceAddress !== values.serviceAddress.trim())
      throw new BadRequestException('服务地址与所选坐标的解析地址不一致，请重新选点确认');
    return;
  }
  const resolved = await resolveServiceAddress(values.serviceAddress);
  const same = (left: string, right: string) =>
    left === right || (left && right && (left.includes(right) || right.includes(left)));
  if (!same(resolved.province, values.province) || !same(resolved.city, values.city) ||
      !same(resolved.district, values.district))
    throw new BadRequestException('服务地址与识别结果不一致（识别为' +
      resolved.province + resolved.city + resolved.district + '），请重新识别后再提交');
  if (Math.abs(resolved.longitude - longitude) > 0.01 ||
      Math.abs(resolved.latitude - latitude) > 0.01)
    throw new BadRequestException('服务地址与坐标不一致，请重新识别后再提交');
}

/** v3 geocode/geo 返回扁平字段；省市可能返回空数组（直辖市等场景）。 */
interface AmapGeocode {
  formatted_address?: string | string[];
  province?: string | string[];
  city?: string | string[];
  district?: string | string[];
  location?: string;
  level?: string | string[];
}

const first = (value: string | string[] | undefined): string => {
  if (!value) return '';
  return Array.isArray(value) ? String(value[0] ?? '') : String(value);
};

/** 直辖市的 city 字段返回空数组或空串，统一归一为省名（与 reverse 口径一致）。 */
const municipalityCity = (province: string, city: string): string => city || province;

async function amap(path: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  const key = process.env.AMAP_WEB_SERVICE_KEY;
  if (!key) throw new ServiceUnavailableException('地址服务尚未配置');
  let data: Record<string, unknown>;
  try {
    const response = await fetch(
      'https://restapi.amap.com/v3/' + path + '?' + new URLSearchParams({ ...params, key }),
      { signal: AbortSignal.timeout(12000) },
    );
    if (!response.ok) throw Error();
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new ServiceUnavailableException('高德地址服务暂时不可用，请重试');
  }
  if (data.status !== '1')
    throw new ServiceUnavailableException('高德地址服务返回错误（' + String(data.infocode ?? 'unknown') + '）');
  return data;
}

export async function resolveServiceAddress(rawAddress: string): Promise<ResolvedServiceAddress> {
  const address = rawAddress.trim();
  if (!address) throw new BadRequestException('请填写服务地址');
  if (address.length > 200) throw new BadRequestException('服务地址过长，请控制在200字以内');
  const data = await amap('geocode/geo', { address, output: 'JSON' });
  const geocode = (data.geocodes as AmapGeocode[] | undefined)?.[0];
  if (!geocode) throw new BadRequestException('未能识别该地址，请补充城市、区县或镇街后重试');
  const province = first(geocode.province);
  const city = municipalityCity(province, first(geocode.city));
  const district = first(geocode.district);
  const [lng, lat] = String(geocode.location ?? '').split(',').map(Number);
  if (!province || !city || !district || !Number.isFinite(lng) || !Number.isFinite(lat))
    throw new BadRequestException('该地址未能识别完整省市区或坐标，请补充镇街、门牌号或工程地点名称');
  // level：门牌号/门址/兴趣点/住宅区=精确；区县/街道/乡镇/道路/村庄级=定位过粗，要求补充后重试。
  const level = first(geocode.level);
  if (['区县', '街道', '乡镇', '道路', '区', '县', '村庄'].includes(level))
    throw new BadRequestException('定位过粗（仅识别到' + level + '），请在地址中补充街道、门牌号或工程地点名称后重试');
  // v3 geocode/geo 不返回 township（恒为空数组），按坐标 regeo 反查补齐镇街（网格匹配依赖镇街）。
  let town = '';
  try {
    const regeo = await amap('geocode/regeo', { location: lng + ',' + lat, extensions: 'base', radius: '200' });
    const component = (regeo.regeocode as { addressComponent?: { township?: string | string[] } } | undefined)
      ?.addressComponent;
    town = first(component?.township);
  } catch {
    /* 镇街补齐失败不阻塞识别，退化为按区县兜底网格匹配。 */
  }
  return {
    province,
    city,
    district,
    town,
    serviceAddress: first(geocode.formatted_address) || address,
    longitude: lng,
    latitude: lat,
  };
}

/** geocode/geo 无候选数概念；同名歧义用 place/text 候选的省市区分布判定。 */
export async function hasAmbiguousPoi(address: string): Promise<boolean> {
  const key = process.env.AMAP_WEB_SERVICE_KEY;
  if (!key) return false;
  let data: { status?: string; pois?: Array<{ pname?: string; cityname?: string; adname?: string }> };
  try {
    const response = await fetch(
      'https://restapi.amap.com/v3/place/text?' +
        new URLSearchParams({ key, keywords: address.trim(), offset: '10', page: '1', extensions: 'base' }),
      { signal: AbortSignal.timeout(12000) },
    );
    if (!response.ok) return false;
    data = await response.json();
  } catch {
    return false;
  }
  if (data.status !== '1') return false;
  const pois = data.pois ?? [];
  if (pois.length < 2) return false;
  const regions = new Set(
    pois.map((poi) => [poi.pname, poi.cityname, poi.adname].filter(Boolean).join('|')),
  );
  return regions.size > 1;
}
