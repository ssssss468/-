import {loadMap} from './DeliveryLocationPicker';
export interface CheckinLocation {longitude:number;latitude:number;address:string}
export async function locateForCheckin():Promise<CheckinLocation>{
 const sdk=await loadMap();
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('定位超时，请确认定位授权后重试')),20000);
  sdk.plugin(['AMap.Geolocation'],()=>{
   const geo=new sdk.Geolocation({enableHighAccuracy:true,timeout:15000,convert:true,GeoLocationFirst:true,noIpLocate:3,maximumAge:0,needAddress:true});
   geo.getCurrentPosition((status,result)=>{
    if(status!=='complete'||!result.position){clearTimeout(timer);reject(Error('定位失败，请允许浏览器和手机定位权限后重试'));return;}
    const longitude=result.position.getLng(),latitude=result.position.getLat();
    if(!Number.isFinite(longitude)||!Number.isFinite(latitude)||(longitude===0&&latitude===0)||Math.abs(longitude)>180||Math.abs(latitude)>90||result.location_type?.toLowerCase()==='ip'){clearTimeout(timer);reject(Error('未获取到有效现场位置，请重新定位'));return;}
    const finish = (address?: string) => {
      clearTimeout(timer);
      if (!address?.trim()) reject(Error('地址解析失败，请重新定位'));
      else resolve({ longitude, latitude, address: address.trim() });
    };
    if (result.formattedAddress?.trim()) return finish(result.formattedAddress);
    sdk.plugin(['AMap.Geocoder'], () => {
      if (!sdk.Geocoder) return finish();
      new sdk.Geocoder().getAddress([longitude, latitude], (status, result) =>
        finish(status === 'complete' ? result?.regeocode?.formattedAddress : undefined));
    });
   });
  });
 });
}
