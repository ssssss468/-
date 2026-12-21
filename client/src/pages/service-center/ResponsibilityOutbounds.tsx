import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { contractDetailUrl, loadContractOutbounds, plmpOutboundUrl } from './contract-outbounds';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

export function ContractOutbounds({ contractNo, registered = [], onSelect }: {
  contractNo: string;
  registered?: string[];
  onSelect: (number: string) => void;
}) {
  const outbounds = useQuery({
    queryKey: ['responsibility-contract-outbounds', contractNo],
    queryFn: ({ signal }) => loadContractOutbounds(contractNo, signal),
    staleTime: 60_000,
    retry: false,
  });
  const live = outbounds.data ?? [];
  const numbers = [...new Set([...live, ...registered])];
  const onlyRegistered = registered.some(number => !live.includes(number));
  return <section className="contract-service-notes" aria-label="合同出库记录">
    <h3>合同出库记录{numbers.length > 0 ? ' · ' + numbers.length + ' 单' : ''}</h3>
    {numbers.length > 0 && <ul className="flex flex-wrap gap-2" aria-label="出库单号">
      {numbers.map(number => <li key={number}>
        <Button variant="outline" size="sm" className="h-7" onClick={() => onSelect(number)}
          title={live.includes(number) ? undefined : '艾服务批次已登记'}>{number}</Button>
      </li>)}
    </ul>}
    {outbounds.isPending && <p role="status">正在查询合同系统出库记录…</p>}
    {outbounds.isError && <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-600" role="status">
      <span>{numbers.length > 0 ? '已显示艾服务登记的单号。' : ''}{outbounds.error.message}。</span>
      <Button variant="ghost" size="sm" className="h-7 px-2" disabled={outbounds.isFetching} onClick={() => void outbounds.refetch()}>重试</Button>
      <UniversalLink to={contractDetailUrl(contractNo)} target="_blank" rel="noreferrer" className="underline">打开合同管理系统</UniversalLink>
    </div>}
    {outbounds.isSuccess && (numbers.length === 0 ? <p>暂无销售出库记录</p> :
      onlyRegistered && <p>含艾服务已登记、合同系统本次未返回的单号。</p>)}
  </section>;
}

export function OutboundDetails({ outboundNo, onClose }: { outboundNo: string; onClose: () => void }) {
  const src = plmpOutboundUrl(outboundNo);
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="flex h-[min(780px,92dvh)] w-[96vw] max-w-6xl flex-col gap-3 sm:max-w-6xl">
      <DialogHeader className="pr-8">
        <DialogTitle>出库记录 · {outboundNo}</DialogTitle>
        <DialogDescription className="sr-only">PLMP 出库记录详细</DialogDescription>
        <UniversalLink to={src} target="_blank" rel="noreferrer" className="w-fit text-sm text-primary underline">在 PLMP 中打开</UniversalLink>
      </DialogHeader>
      <iframe key={src} title={'出库记录详细 ' + outboundNo} src={src} className="min-h-0 w-full flex-1 border-0" />
    </DialogContent>
  </Dialog>;
}
