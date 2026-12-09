import { useQuery } from '@tanstack/react-query';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { serviceCenter } from '@/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api-error';
import type { BusinessRecord } from '@shared/api.interface';
import { display } from './RecordEditor';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

export default function ProjectGridPanel({ gridIds }: { gridIds: string[] }) {
  const query = useQuery({
    queryKey: ['project-grid-details', gridIds],
    queryFn: () =>
      Promise.all(gridIds.map((id: string) => serviceCenter.get('grids', id))),
    enabled: gridIds.length > 0,
  });
  if (!gridIds.length) return <p className="compact-empty">尚未关联服务网格</p>;
  if (query.isPending)
    return (
      <div aria-label="正在加载服务网格" className="space-y-3">
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  if (query.error)
    return (
      <div role="alert">
        <p>{getApiErrorMessage(query.error)}</p>
        <Button variant="outline" onClick={() => query.refetch()}>
          重新加载网格
        </Button>
      </div>
    );
  return (
    <div className="project-grid-details">
      {query.data.map((row: BusinessRecord) => {
        const source: string = String(row.values['CRM来源链接'] ?? '');
        const safeSource: boolean = source.startsWith(
          'https://akeparking.feishu.cn/base/Ltr8bojQVasP7lscpSdchdwZndg?',
        );
        return (
          <section
            key={row.id}
            className="rounded-lg border border-border bg-white p-4 space-y-3"
            aria-label={'服务网格 ' + row.name}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 text-base font-semibold">
                <ShieldCheck size={18} />
                {row.name}
              </h3>
              <span
                className={
                  'status-pill ' +
                  (row.values['状态'] === '停用' ? 'inactive' : 'active')
                }
              >
                {display(row, '状态')}
              </span>
            </div>
            <dl className="details-grid">
              <div>
                <dt>覆盖地域</dt>
                <dd>{display(row, '地域范围')}</dd>
              </div>
              <div>
                <dt>CRM网格员</dt>
                <dd>{display(row, '网格负责人')}</dd>
              </div>
              {row.values['CRM同步状态'] && (
                <div>
                  <dt>同步状态</dt>
                  <dd>{display(row, 'CRM同步状态')}</dd>
                </div>
              )}
              {row.values['最近同步时间'] && (
                <div>
                  <dt>最近同步</dt>
                  <dd>{display(row, '最近同步时间')}</dd>
                </div>
              )}
            </dl>
            {safeSource && (
              <UniversalLink
                to={source}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"
              >
                <ExternalLink size={14} />
                在CRM查看网格
              </UniversalLink>
            )}
          </section>
        );
      })}
    </div>
  );
}
