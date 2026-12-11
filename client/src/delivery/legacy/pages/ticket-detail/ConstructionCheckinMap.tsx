import {useEffect,useRef,useState} from 'react';
import {loadMap} from './DeliveryLocationPicker';
import {locateForCheckin,type CheckinLocation} from './amap-checkin';
import {Button} from '@client/src/delivery/legacy/components/ui/button';
import {getErrorMessage} from '@client/src/delivery/legacy/utils/api-error';
export default function ConstructionCheckinMap({saved,onLocated,autoLocate=true}:{autoLocate?:boolean;saved?:CheckinLocation;onLocated:(location:CheckinLocation)=>void}){
 const element=useRef<HTMLDivElement>(null),callback=useRef(onLocated);callback.current=onLocated;
 const [point,setPoint]=useState<CheckinLocation|undefined>(saved),[error,setError]=useState(''),[locating,setLocating]=useState(false),[attempt,setAttempt]=useState(0);
 useEffect(()=>{let live=true;if(saved){setPoint(saved);return;}if(!autoLocate)return;setLocating(true);setError('');void locateForCheckin().then(location=>{if(live){setPoint(location);callback.current(location);}}).catch(e=>{if(live)setError(getErrorMessage(e,'定位失败'));}).finally(()=>{if(live)setLocating(false);});return()=>{live=false;};},[saved?.longitude,saved?.latitude,attempt,autoLocate]);
 useEffect(()=>{let live=true;let destroy:(()=>void)|undefined;void loadMap().then(sdk=>{if(!live||!element.current||!point)return;const center:[number,number]=[point.longitude,point.latitude],map=new sdk.Map(element.current,{zoom:17,center});map.add(new sdk.Marker({position:center,draggable:false}));destroy=()=>map.destroy();}).catch(e=>{if(live)setError(getErrorMessage(e,'地图加载失败'));});return()=>{live=false;destroy?.();};},[point?.longitude,point?.latitude]);
 return <section className="space-y-2"><div ref={element} aria-label="签到位置地图" className="h-56 w-full rounded border bg-muted"/>{locating&&<p role="status">正在自动定位…</p>}{point&&<p className="text-sm">{point.address||'已获取坐标，签到时解析地址'}（{point.longitude.toFixed(6)}，{point.latitude.toFixed(6)}）</p>}{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}{!autoLocate&&!saved&&<p>历史记录未保存有效签到位置</p>}{autoLocate&&!saved&&<Button type="button" variant="outline" disabled={locating} onClick={()=>setAttempt(v=>v+1)}>重新定位</Button>}</section>;
}
