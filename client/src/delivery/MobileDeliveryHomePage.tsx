import rawHtml from '../../public/mobile-delivery-home.html?raw';
import { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Skeleton } from '@client/src/components/ui/skeleton';
import DeliveryLocationPicker, { type PickedLocation } from './legacy/pages/ticket-detail/DeliveryLocationPicker';

interface MobileCreateContext {
  canCreate: boolean;
}

const MobileDeliveryHomePage = ({ initialCreate = false }: { initialCreate?: boolean }) => {
  const frame = useRef<HTMLIFrameElement>(null);
  const [point, setPoint] = useState<{address:string;longitude:number|null;latitude:number|null} | null>(null);
  const access = useQuery({
    queryKey: ['mobile-work-context'],
    queryFn: async () => (await http.get<MobileCreateContext>('/api/delivery-migrated/mobile-work/context')).data,
    enabled: initialCreate, retry: false, staleTime: 0, gcTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: 'always',
  });
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== window.location.origin) return;
      if (event.data?.type === 'delivery:pick-location') {
        const pair = String(event.data.coordinates || '').split(',').map(Number);
        const valid = pair.length === 2 && pair.every(Number.isFinite) && Math.abs(pair[0]) <= 180 && Math.abs(pair[1]) <= 90;
        setPoint({address:String(event.data.address || '').slice(0,255),longitude:valid?pair[0]:null,latitude:valid?pair[1]:null});
      }
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);
  if (initialCreate && !(access.isSuccess && !access.isFetching)) {
    return (
      <div className="grid gap-4 p-4" aria-busy="true">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (initialCreate && access.data?.canCreate !== true) return <Navigate to="/delivery/m" replace />;
  const selected = (location: PickedLocation) => {
    frame.current?.contentWindow?.postMessage({type: 'delivery:location-selected', location}, window.location.origin);
    setPoint(null);
  };
  return (
    <>
    <iframe
      ref={frame}
      srcDoc={initialCreate ? rawHtml.replace('<body>', '<body data-client-create="true">') : rawHtml}
      title="交付工单移动端"
      style={{ width: '100%', height: '100dvh', border: 'none', display: 'block' }}
    />
    {point !== null && <DeliveryLocationPicker {...point} onClose={() => setPoint(null)} onSelect={selected}/>}
    </>
  );
};

export default MobileDeliveryHomePage;
