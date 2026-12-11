import {loadMap} from './DeliveryLocationPicker';
export interface CheckinLocation {longitude:number;latitude:number;address:string}
export async function locateForCheckin():Promise<CheckinLocation>{
 const sdk=await loadMap();
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('定位超时，请确认定位授权后重试')),20000);
  sdk.plugin(['AMap.Geolocation'],()=>{
   const geo=new sdk.Geolocation({enableHighAccuracy:true,timeout:15000,convert:true,GeoLocationFirst:true,noIpLocate:3,maximumAge:0,needAddress:true});
   geo.getCurrentPosition((status,result)=>{clearTimeout(timer);
    if(status!=='complete'||!result.position){reject(Error('定位失败，请允许浏览器和手机定位权限后重试'));return;}
    const longitude=result.position.getLng(),latitude=result.position.getLat();
    if(!Number.isFinite(longitude)||!Number.isFinite(latitude)||(longitude===0&&latitude===0)||result.location_type==='ip'){reject(Error('未获取到有效现场位置，请重新定位'));return;}
    resolve({longitude,latitude,address:result.formattedAddress||''});
   });
  });
 });
}
