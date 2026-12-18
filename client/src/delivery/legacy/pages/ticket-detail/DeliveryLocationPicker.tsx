import { useEffect, useRef, useState } from 'react';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@client/src/delivery/legacy/components/ui/dialog';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';

type Point = [number, number];
interface LngLat { getLng(): number; getLat(): number }
interface MapEvent { lnglat: LngLat }
interface MapInstance { on(name: string, callback: (event: MapEvent) => void): void; add(marker: Marker): void; setZoomAndCenter(zoom: number, center: Point): void; destroy(): void }
interface Marker { on(name: string, callback: (event: MapEvent) => void): void; setPosition(point: Point): void }
interface GeoResult { position?: LngLat;formattedAddress?:string;location_type?:string }
interface Geolocation { getCurrentPosition(callback:(status:string,result:GeoResult)=>void):void }
interface MapSdk {
  Geocoder?: new() => { getAddress(point: Point, callback: (status: string, result?: { regeocode?: { formattedAddress?: string } }) => void): void };
  Map: new(element: HTMLElement, options: {zoom: number;center?: Point}) => MapInstance; Marker: new(options:{position?:Point;draggable:boolean})=>Marker; Geolocation:new(options:{enableHighAccuracy:boolean;timeout:number;convert:boolean;GeoLocationFirst?:boolean;noIpLocate?:number;maximumAge?:number;needAddress?:boolean})=>Geolocation; plugin(names:string[], callback:()=>void):void }
interface MapWindow extends Window { AMap?: MapSdk; _AMapSecurityConfig?: {serviceHost?:string;securityJsCode?:string} }
export interface PickedLocation {longitude:number;latitude:number;province:string;city:string;district:string;town:string;serviceAddress:string}
interface Props {longitude:number|null;latitude:number|null;address:string;onClose:()=>void;onSelect:(location:PickedLocation)=>void}
interface MapConfig {key:string|null;securityJsCode:string|null;serviceHost:string|null}
let sdkLoading:Promise<MapSdk>|null=null;
export async function loadMap():Promise<MapSdk> {
 const win=window as MapWindow;if(win.AMap)return win.AMap;
 if(!sdkLoading)sdkLoading=(async()=>{const {data}=await axiosForBackend<MapConfig>({url:'/api/delivery-migrated/delivery/map-config',method:'GET'});if(!data.key)throw new Error('地图未配置，请联系管理员接入高德地图配置');win._AMapSecurityConfig=data.serviceHost?{serviceHost:data.serviceHost}:data.securityJsCode?{securityJsCode:data.securityJsCode}:{};return new Promise<MapSdk>((resolve,reject)=>{const script=document.createElement('script');const timer=setTimeout(()=>{script.remove();reject(new Error('地图加载超时，请重试'))},20000);script.src='https://webapi.amap.com/maps?v=2.0&key='+encodeURIComponent(data.key);script.onload=()=>{clearTimeout(timer);if(win.AMap){resolve(win.AMap)}else{reject(new Error('地图加载失败'))}};script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error('地图加载失败，请检查配置和网络'))};document.head.appendChild(script)})})().catch(error=>{sdkLoading=null;throw error});
 return sdkLoading;
}
interface SearchResult {id:string;name:string;address:string;longitude:number;latitude:number}
export default function DeliveryLocationPicker({longitude,latitude,address,onClose,onSelect}:Props){
 const element=useRef<HTMLDivElement>(null),map=useRef<MapInstance|null>(null),marker=useRef<Marker|null>(null),geo=useRef<Geolocation|null>(null),sequence=useRef(0);
 const initial=useRef({longitude,latitude});
 const locationTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [keyword,setKeyword]=useState(address),[selected,setSelected]=useState<PickedLocation|null>(null),[error,setError]=useState(''),[ready,setReady]=useState(false),[locating,setLocating]=useState(false),[attempt,setAttempt]=useState(0),[results,setResults]=useState<SearchResult[]>([]);
 const pickRef=useRef<(point:Point)=>void>(()=>{});
 pickRef.current=(point:Point)=>{if(locationTimer.current)clearTimeout(locationTimer.current);const request=++sequence.current;setSelected(null);setResults([]);setLocating(true);setError('');marker.current?.setPosition(point);map.current?.setZoomAndCenter(17,point);
  axiosForBackend.get<PickedLocation>('/api/delivery-migrated/maps/reverse',{params:{longitude:point[0],latitude:point[1]}}).then(({data})=>{if(request===sequence.current)setSelected(data)}).catch((cause:unknown)=>{if(request===sequence.current)setError(getErrorMessage(cause,'地址解析失败，请重新选点'))}).finally(()=>{if(request===sequence.current)setLocating(false)});
 };
 useEffect(()=>{let cancelled=false;setError('');setReady(false);setSelected(null);setResults([]);setLocating(false);loadMap().then(sdk=>{if(cancelled||!element.current)return;sdk.plugin(['AMap.Geolocation'],()=>{if(cancelled||!element.current)return;const {longitude:lng,latitude:lat}=initial.current;const center:Point|undefined=lng!==null&&lat!==null&&Number.isFinite(lng)&&Number.isFinite(lat)&&Math.abs(lng)<=180&&Math.abs(lat)<=90?[lng,lat]:undefined;
  map.current=new sdk.Map(element.current,{zoom:center?16:11,center});marker.current=new sdk.Marker({position:center,draggable:true});map.current.add(marker.current);geo.current=new sdk.Geolocation({enableHighAccuracy:true,timeout:12000,convert:true});
  map.current.on('click',event=>pickRef.current([event.lnglat.getLng(),event.lnglat.getLat()]));marker.current.on('dragend',event=>pickRef.current([event.lnglat.getLng(),event.lnglat.getLat()]));setReady(true);if(center)pickRef.current(center);
 })}).catch((cause:unknown)=>{if(!cancelled)setError(getErrorMessage(cause,'地图加载失败'))});return()=>{cancelled=true;sequence.current++;if(locationTimer.current)clearTimeout(locationTimer.current);map.current?.destroy();map.current=null;marker.current=null;geo.current=null}},[attempt]);
 const search=async()=>{if(!keyword.trim()||!ready)return;const request=++sequence.current;setSelected(null);setLocating(true);setError('');setResults([]);try{const {data}=await axiosForBackend.get<{items:SearchResult[]}>('/api/delivery-migrated/maps/search',{params:{keyword:keyword.trim()}});if(request!==sequence.current)return;setResults(data.items);if(!data.items.length)setError('未找到地点，请补充省市或详细名称');}catch(cause){if(request===sequence.current)setError(getErrorMessage(cause,'地址搜索失败'));}finally{if(request===sequence.current)setLocating(false)}};
 const currentLocation=()=>{if(!geo.current)return;const request=++sequence.current;setLocating(true);setSelected(null);setResults([]);setError('');locationTimer.current=setTimeout(()=>{if(request!==sequence.current)return;++sequence.current;setLocating(false);setError('当前位置查询超时，请搜索地点或手动选点')},13000);geo.current.getCurrentPosition((status,result)=>{if(request!==sequence.current)return;if(locationTimer.current)clearTimeout(locationTimer.current);if(status!=='complete'||!result.position){setLocating(false);setError('无法获取当前位置，请允许浏览器定位，或搜索地点后选点');return;}pickRef.current([result.position.getLng(),result.position.getLat()])})};
 return <Dialog open onOpenChange={open=>{if(!open)onClose()}}><DialogContent className="max-h-[95dvh] overflow-y-auto sm:max-w-4xl"><DialogHeader><DialogTitle>选择位置</DialogTitle><DialogDescription>搜索地点或定位当前位置，也可点击地图、拖动标记选点。</DialogDescription></DialogHeader>
 <div className="flex flex-wrap gap-2"><Input aria-label="搜索位置" className="min-w-0 flex-1" value={keyword} onChange={e=>setKeyword(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void search()}}}/><Button type="button" onClick={()=>void search()} disabled={!ready||locating}>搜索</Button><Button type="button" variant="outline" onClick={currentLocation} disabled={!ready||locating}>当前位置</Button></div>
 {error&&<p role="alert" className="text-sm text-destructive">{error} <Button type="button" variant="ghost" onClick={()=>setAttempt(v=>v+1)}>重新加载</Button></p>}
 {results.length>0&&<ul aria-label="地址搜索结果" className="max-h-40 overflow-y-auto rounded border">{results.map(result=><li key={result.id}><button type="button" className="w-full border-b p-3 text-left text-sm hover:bg-muted" onClick={()=>pickRef.current([result.longitude,result.latitude])}><strong>{result.name}</strong><span className="block text-muted-foreground">{result.address}</span></button></li>)}</ul>}
 <div ref={element} className="h-[min(45dvh,420px)] min-h-60 w-full rounded-md border bg-muted"/>{!ready&&!error&&<p>地图加载中…</p>}
 <p aria-live="polite" className="text-sm">{locating?'正在查询位置…':selected?selected.serviceAddress+'（'+selected.longitude+', '+selected.latitude+'）':'请在地图上选择位置'}</p>{selected&&<p className="text-sm text-muted-foreground">行政区：{[selected.province,selected.city,selected.district,selected.town].filter(Boolean).join(' / ')}</p>}<div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>取消</Button><Button type="button" disabled={!selected||locating} onClick={()=>{if(selected){onSelect(selected);onClose()}}}>使用该位置</Button></div></DialogContent></Dialog>;
}
