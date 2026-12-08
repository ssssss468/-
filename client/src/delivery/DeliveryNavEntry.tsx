import {useQuery} from '@tanstack/react-query';
import {axiosForBackend as http} from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {NavLink} from 'react-router-dom';import {ClipboardList} from 'lucide-react';
export default function DeliveryNavEntry(){const q=useQuery({queryKey:['delivery-access'],queryFn:async()=>(await http.get<{canManage:boolean}>('/api/delivery-migrated/access')).data,retry:false});if(!q.data)return null;return <NavLink className="service-nav" to={q.data.canManage?'/delivery/tickets/delivery':'/delivery/m'}><ClipboardList size={18}/><span>交付工单</span></NavLink>;}
