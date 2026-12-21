import { Image } from '@client/src/delivery/legacy/components/ui/image';
import { deliveryStorageUrl } from '@shared/delivery-source/storage-url';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
interface Props {url:string;name:string;onRemove?:()=>void;removeDisabled?:boolean}
export function isImageAttachment(name:string,url=''){
 const path=(name+' '+url).split(/[?#]/)[0].toLowerCase();
 return /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/.test(path);
}
export function TicketAttachment({url,name,onRemove,removeDisabled=false}:Props){
 const safe=/^https?:\/\//i.test(url)||(url.startsWith('/')&&!url.startsWith('//'));
 if(!safe)return <span className="text-sm text-muted-foreground">{name}（附件地址不可用）</span>;
 url=deliveryStorageUrl(url,window.location.origin);
 const path=url.split(/[?#]/)[0].toLowerCase();
 const image=isImageAttachment(name,path);
 const removeButton=onRemove&&image?<Button type="button" size="icon" variant="destructive" disabled={removeDisabled} aria-label={'删除图片 '+name} className="absolute right-1 top-1 z-10 h-8 w-8 rounded-full shadow-sm" onClick={event=>{event.preventDefault();event.stopPropagation();onRemove();}}><Trash2 className="h-4 w-4" aria-hidden="true"/></Button>:null;
 if(/\.(mp4|webm|mov)$/.test(path))return <div className="ticket-attachment-media relative w-full max-w-md"><video src={url} controls preload="metadata" className="max-h-64 w-full rounded-md border"/><UniversalLink to={url} target="_blank" rel="noreferrer" className="ticket-attachment-name text-xs text-primary underline">{name}</UniversalLink></div>;
 return <div className="relative min-w-0">{removeButton}<UniversalLink to={url} target="_blank" rel="noreferrer" className={'ticket-attachment '+(image?'ticket-attachment-image':'ticket-attachment-file')}>
   {/\.(jpe?g|png|webp|gif|bmp|heic|heif)$/.test(path)?<Image src={url} width={160} alt={name} className="ticket-attachment-preview h-28 w-40 rounded-md border object-cover"/>:null}
   <span className="ticket-attachment-name">{name}</span>
 </UniversalLink></div>;
}
