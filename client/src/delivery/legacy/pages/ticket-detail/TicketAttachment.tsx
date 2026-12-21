import { Image } from '@client/src/delivery/legacy/components/ui/image';
import { deliveryStorageUrl } from '@shared/delivery-source/storage-url';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
interface Props {url:string;name:string}
export function TicketAttachment({url,name}:Props){
 const safe=/^https?:\/\//i.test(url)||(url.startsWith('/')&&!url.startsWith('//'));
 if(!safe)return <span className="text-sm text-muted-foreground">{name}（附件地址不可用）</span>;
 url=deliveryStorageUrl(url,window.location.origin);
 const path=url.split(/[?#]/)[0].toLowerCase();
 if(/\.(mp4|webm|mov)$/.test(path))return <div className="ticket-attachment-media w-full max-w-md"><video src={url} controls preload="metadata" className="max-h-64 w-full rounded-md border"/><UniversalLink to={url} target="_blank" rel="noreferrer" className="ticket-attachment-name text-xs text-primary underline">{name}</UniversalLink></div>;
 return <UniversalLink to={url} target="_blank" rel="noreferrer" className={'ticket-attachment '+(/\.(jpe?g|png|webp|gif|bmp|heic|heif)$/.test(path)?'ticket-attachment-image':'ticket-attachment-file')}>
   {/\.(jpe?g|png|webp|gif|bmp|heic|heif)$/.test(path)?<Image src={url} width={160} alt={name} className="ticket-attachment-preview h-28 w-40 rounded-md border object-cover"/>:null}
   <span className="ticket-attachment-name">{name}</span>
 </UniversalLink>;
}
