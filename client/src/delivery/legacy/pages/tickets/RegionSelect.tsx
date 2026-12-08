import regions from '@client/src/delivery/legacy/data/regions.json';
import {Select,SelectTrigger,SelectValue,SelectContent,SelectItem} from '@client/src/delivery/legacy/components/ui/select';
type Region={province:string;city:string;district:string};
export default function RegionSelect({value,onChange,errors}:{value:Region;onChange:(value:Region)=>void;errors:Partial<Record<keyof Region,string>>}){
 const province=regions.find(p=>p.name===value.province),city=province?.children.find(c=>c.name===value.city);
 const items={province:regions.map(p=>p.name),city:province?.children.map(c=>c.name)??[],district:city?.children.map(d=>d.name)??[]};
 return <>{(['province','city','district'] as const).map(key=>{const label={province:'省',city:'市',district:'区'}[key],options=[...new Set(items[key])];return <div className="space-y-2" key={key}><label className="text-sm font-medium" htmlFor={'region-'+key}>{label} *</label><Select value={value[key]||undefined} disabled={key==='city'?!value.province:key==='district'?!value.city:false} onValueChange={v=>onChange(key==='province'?{province:v,city:'',district:''}:key==='city'?{...value,city:v,district:''}:{...value,district:v})}><SelectTrigger id={'region-'+key} aria-label={label}><SelectValue placeholder={'请选择'+label}/></SelectTrigger><SelectContent>{value[key]&&!options.includes(value[key])&&<SelectItem value={value[key]}>{value[key]}（来源值）</SelectItem>}{options.map(name=><SelectItem key={name} value={name}>{name}</SelectItem>)}</SelectContent></Select>{errors[key]&&<p className="text-sm text-destructive">{errors[key]}</p>}</div>})}</>;
}
