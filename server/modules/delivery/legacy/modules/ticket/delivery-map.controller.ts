import { Controller, Get, Query, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { NeedLogin, CanRole } from '@lark-apaas/fullstack-nestjs-core';
import { resolveServiceAddress, hasAmbiguousPoi } from './amap-geocode';

@Controller('api/delivery-migrated/maps')
@NeedLogin()
export class DeliveryMapController {
  private async request(path: string, params: Record<string, string>) {
    const key = process.env.AMAP_WEB_SERVICE_KEY;
    if (!key) throw new ServiceUnavailableException('地址服务尚未配置');
    let data;
    try {
      const response = await fetch('https://restapi.amap.com/v3/' + path + '?' + new URLSearchParams({ ...params, key }), { signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw Error();
      data = await response.json();
    } catch { throw new ServiceUnavailableException('高德地址服务暂时不可用，请重试'); }
    if (data.status !== '1') throw new ServiceUnavailableException('高德地址服务返回错误（' + String(data.infocode || 'unknown') + '）');
    return data;
  }

  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Get('search')
  async search(@Query('keyword') keyword: string) {
    if (typeof keyword !== 'string' || !keyword.trim() || keyword.length > 200) throw new BadRequestException('请输入地点名称或详细地址');
    const data = await this.request('place/text', { keywords: keyword.trim(), offset: '8', page: '1', extensions: 'base' });
    return { items: (data.pois || []).map((poi: { id: string; name: string; address: string | string[]; pname: string; cityname: string; adname: string; location: string }) => ({
      id: poi.id, name: poi.name, address: [poi.pname, poi.cityname, poi.adname, typeof poi.address === 'string' ? poi.address : ''].filter(Boolean).join(''),
      longitude: Number(poi.location.split(',')[0]), latitude: Number(poi.location.split(',')[1]),
    })).filter((point: { longitude: number; latitude: number }) => Number.isFinite(point.longitude) && Number.isFinite(point.latitude)) };
  }

  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Get('reverse')
  async reverse(@Query('longitude') lng: string, @Query('latitude') lat: string) {
    const longitude = Number(lng), latitude = Number(lat);
    if (!lng?.trim() || !lat?.trim() || !Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(longitude) > 180 || Math.abs(latitude) > 90) throw new BadRequestException('请选择有效位置');
    const data = await this.request('geocode/regeo', { location: longitude + ',' + latitude, extensions: 'base', radius: '100' });
    const info = data.regeocode, component = info?.addressComponent;
    if (!info?.formatted_address || !component?.province || !component?.district) throw new ServiceUnavailableException('该位置未能解析完整省市区，请重新选点');
    return { longitude, latitude, province: component.province, city: typeof component.city === 'string' && component.city ? component.city : component.province, district: component.district, town: typeof component.township === 'string' ? component.township : '', serviceAddress: info.formatted_address };
  }

  /**
   * 服务地址正向识别：地址文本 → 四级行政区 + 坐标。
   * 识别不完整、定位过粗、同名歧义分别抛错；createDelivery 落库前还会做二次一致性校验。
   */
  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Get('geocode')
  async geocode(@Query('address') address: string) {
    if (typeof address !== 'string' || !address.trim()) throw new BadRequestException('请填写服务地址');
    const resolved = await resolveServiceAddress(address);
    if (await hasAmbiguousPoi(address))
      throw new BadRequestException('该地址存在多个同名地点，请在地址中补充市、区或镇街名称以精确定位');
    return resolved;
  }
}
