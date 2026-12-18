import { text, type BaseRow } from './base-value';

export interface ProjectAddressInfo {
  address: string;
  longitude: number | null;
  latitude: number | null;
}

export function projectAddressInfo(row: BaseRow | undefined): ProjectAddressInfo {
  if (!row) return { address: '', longitude: null, latitude: null };
  const address = text(row.fields['详细地址']).trim();
  const lngRaw = row.fields['签到经度'];
  const latRaw = row.fields['签到纬度'];
  const longitude = lngRaw === null || lngRaw === undefined || lngRaw === '' ? Number.NaN : Number(lngRaw);
  const latitude = latRaw === null || latRaw === undefined || latRaw === '' ? Number.NaN : Number(latRaw);
  if (Number.isFinite(longitude) && Number.isFinite(latitude))
    return { address, longitude, latitude };
  const location = row.fields['定位'];
  if (location && typeof location === 'object' && !Array.isArray(location) && 'location' in location) {
    const [lng, lat] = String((location as { location?: unknown }).location ?? '').split(',').map(Number);
    if (Number.isFinite(lng) && Number.isFinite(lat))
      return { address, longitude: lng, latitude: lat };
  }
  return { address, longitude: null, latitude: null };
}
