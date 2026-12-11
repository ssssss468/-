import {BadRequestException,ServiceUnavailableException} from '@nestjs/common';
export async function resolveCheckinAddress(longitude:number,latitude:number):Promise<string>{
 if(!Number.isFinite(longitude)||!Number.isFinite(latitude)||Math.abs(longitude)>180||Math.abs(latitude)>90||(longitude===0&&latitude===0))throw new BadRequestException('请先获取真实签到位置');
 const key=process.env.AMAP_WEB_SERVICE_KEY;if(!key)throw new ServiceUnavailableException('签到地址服务尚未配置');
 let data;
 try{const response=await fetch('https://restapi.amap.com/v3/geocode/regeo?'+new URLSearchParams({key,location:longitude+','+latitude,extensions:'base'}),{signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error();data=await response.json();}catch{throw new ServiceUnavailableException('签到地址解析失败，请重试');}
 if(data.status!=='1'||!data.regeocode?.formatted_address)throw new ServiceUnavailableException('高德签到地址解析失败（'+String(data.infocode||'unknown')+'）');
 return String(data.regeocode.formatted_address);
}
