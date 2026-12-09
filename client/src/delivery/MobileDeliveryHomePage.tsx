import rawHtml from '../../public/mobile-delivery-home.html?raw';

const MobileDeliveryHomePage = () => {
  return (
    <iframe
      srcDoc={rawHtml}
      title="交付工单移动端"
      style={{ width: '100%', height: '100vh', border: 'none', display: 'block' }}
    />
  );
};

export default MobileDeliveryHomePage;
