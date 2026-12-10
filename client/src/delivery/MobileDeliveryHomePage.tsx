import rawHtml from '../../public/mobile-delivery-home.html?raw';
import { useEffect, useRef, useState } from 'react';
import DeliveryLocationPicker, { type PickedLocation } from './legacy/pages/ticket-detail/DeliveryLocationPicker';

const MobileDeliveryHomePage = () => {
  const frame = useRef<HTMLIFrameElement>(null);
  const [address, setAddress] = useState<string | null>(null);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== window.location.origin) return;
      if (event.data?.type === 'delivery:pick-location') setAddress(String(event.data.address || '').slice(0, 255));
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);
  const selected = (location: PickedLocation) => {
    frame.current?.contentWindow?.postMessage({type: 'delivery:location-selected', location}, window.location.origin);
    setAddress(null);
  };
  return (
    <>
    <iframe
      ref={frame}
      srcDoc={rawHtml}
      title="交付工单移动端"
      style={{ width: '100%', height: '100vh', border: 'none', display: 'block' }}
    />
    {address !== null && <DeliveryLocationPicker longitude={null} latitude={null} address={address} onClose={() => setAddress(null)} onSelect={selected}/>}
    </>
  );
};

export default MobileDeliveryHomePage;
