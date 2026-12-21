import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { contractDetailUrl, loadContractOutbounds, plmpOutboundUrl } from './contract-outbounds';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

export function ContractOutbounds({ contractNo, onSelect }: {
  contractNo: string;
  onSelect: (number: string) => void;
}) {
  const outbounds = useQuery({
    queryKey: ['responsibility-contract-outbounds', contractNo],
    queryFn: ({ signal }) => loadContractOutbounds(contractNo, signal),
    staleTime: 60_000,
    retry: false,
  });
  return <section className="contract-service-notes" aria-label="合同出库记录">
    <h3>合同出库记录{outbounds.isSuccess ? ' · ' + outbounds.data.length + ' 单' : ''}</h3>
    {outbounds.isPending ? <p role="status">正在查询出库记录…</p> :
      outbounds.isError ? <div className="flex flex-wrap items-center gap-2" role="status">
        <span>{outbounds.error.message}</span>
        <Button variant="outline" size="sm" disabled={outbounds.isFetching} onClick={() => void outbounds.refetch()}>重试</Button>
        <Button asChild variant="ghost" size="sm">
          <UniversalLink to={contractDetailUrl(contractNo)} target="_blank" rel="noreferrer">打开合同管理系统</UniversalLink>
        </Button>
      </div> : outbounds.data.length === 0 ? <p>该合同暂无销售出库记录</p> :
        <ul className="mt-2 flex flex-wrap gap-2" aria-label="出库单号">
          {outbounds.data.map(number => <li key={number}>
            <Button variant="outline" size="sm" onClick={() => onSelect(number)}>{number}</Button>
          </li>)}
        </ul>}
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
