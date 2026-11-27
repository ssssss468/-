import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Layers3,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import type {
  BusinessRecord,
  ProjectResourceKey,
} from '../../../../shared/api.interface';
import { display } from './RecordEditor';

const TITLES: Record<ProjectResourceKey, string> = {
  subsystems: '子系统',
  contracts: '关联合同',
  responsibilities: '服务责任',
};
const period = (row: BusinessRecord): string =>
  `${display(row, '服务开始日期')} 至 ${display(row, '服务结束日期')}`;
export default function ProjectResourcesPanel({
  projectId,
  kind,
}: {
  projectId: string;
  kind: ProjectResourceKey;
}) {
  const [cursor, setCursor] = useState<string | undefined>();
  const [previous, setPrevious] = useState<(string | undefined)[]>([]);
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState<BusinessRecord | null>(null);
  const [batch, setBatch] = useState(0);
  const [revision, setRevision] = useState(0);
  const data = useQuery({
    queryKey: ['project-resources', projectId, kind, cursor, status],
    queryFn: () =>
      serviceCenter.projectResources(projectId, kind, {
        cursor,
        status: status === 'all' ? undefined : status,
        pageSize: 20,
      }),
  });
  const result = data.data;
  const urls = result?.contractUrls ?? [];
  const url = urls[batch] ?? urls[0];
  return (
    <div
      className={
        'resource-panel ' + (kind === 'contracts' ? 'contract-panel' : '')
      }
    >
      <div className="section-heading resource-heading">
        <div>
          <h2>
            {TITLES[kind]}
            {result && (
              <span className="resource-count">
                {kind === 'contracts'
                  ? (result.contractCount ?? 0)
                  : (result.total ?? 0)}
              </span>
            )}
          </h2>
          <p>
            {kind === 'contracts'
              ? '合同列表与详情由合同管理系统直接提供'
              : kind === 'subsystems'
                ? '已关联的系统实例及授权信息'
                : '查看服务内容、责任边界与服务有效期'}
          </p>
        </div>
        <div className="heading-actions">
          {kind === 'responsibilities' && (
            <Select
              value={status}
              onValueChange={(value: string) => {
                setStatus(value);
                setCursor(undefined);
                setPrevious([]);
              }}
            >
              <SelectTrigger
                aria-label="筛选责任状态"
                className="status-select"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[
                  'all',
                  '服务中',
                  '待生效',
                  '已到期',
                  '已终止',
                  '状态待核实',
                ].map((value) => (
                  <SelectItem key={value} value={value}>
                    {value === 'all' ? '全部责任状态' : value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {url && (
            <a
              className="resource-open-link"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={14} />
              新窗口打开
            </a>
          )}
          <Button
            variant="outline"
            size="sm"
            aria-label={'刷新' + TITLES[kind]}
            disabled={data.isFetching}
            onClick={() => {
              data.refetch();
              setRevision((value) => value + 1);
            }}
          >
            <RefreshCw size={14} />
            刷新
          </Button>
        </div>
      </div>
      {result?.warnings.map((warning) => (
        <div className="resource-notice" key={warning}>
          <AlertCircle size={16} />
          <span>{warning}</span>
        </div>
      ))}
      {data.isPending && (
        <div className="resource-loading" role="status">
          <LoaderCircle size={20} className="spin" />
          正在加载{TITLES[kind]}…
        </div>
      )}
      {data.error && (
        <div className="resource-error" role="alert">
          <AlertCircle size={26} />
          <h3>{TITLES[kind]}暂时无法载入</h3>
          <p>{getApiErrorMessage(data.error)}</p>
          <Button variant="outline" onClick={() => data.refetch()}>
            重试
          </Button>
        </div>
      )}
      {!data.isPending && !data.error && result && (
        <>
          {kind === 'contracts' ? (
            url ? (
              <>
                {urls.length > 1 && (
                  <div className="resource-batches">
                    <span>合同分 {urls.length} 批展示，每批最多 100 份</span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={batch === 0}
                      onClick={() => setBatch((value) => value - 1)}
                    >
                      上一批
                    </Button>
                    <span>第 {batch + 1} 批</span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={batch + 1 >= urls.length}
                      onClick={() => setBatch((value) => value + 1)}
                    >
                      下一批
                    </Button>
                  </div>
                )}
                <iframe
                  key={url + revision}
                  src={url}
                  title="项目关联合同浏览"
                  className="contract-frame"
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                />
                <p className="embed-help">
                  若页面提示登录或无法显示，请使用“新窗口打开”完成合同系统登录后刷新。访问权限沿用合同系统。
                </p>
              </>
            ) : (
              <ResourceEmpty kind={kind} />
            )
          ) : result.items.length ? (
            <>
              <div className="resource-table-scroll">
                <div
                  role="table"
                  aria-label={TITLES[kind] + '清单'}
                  className={
                    'resource-table ' +
                    (kind === 'subsystems'
                      ? 'subsystem-table'
                      : 'responsibility-table')
                  }
                >
                  <div role="row" className="resource-table-head">
                    {(kind === 'subsystems'
                      ? ['业务系统名称', 'ParkCode', '解决方案', '授权有效期']
                      : [
                          '服务责任',
                          '责任状态',
                          '服务有效期',
                          '关联合同号',
                          '我方责任',
                          '',
                        ]
                    ).map((title, index) => (
                      <div role="columnheader" key={title || index}>
                        {title}
                      </div>
                    ))}
                  </div>
                  {result.items.map((row) => (
                    <div role="row" className="resource-table-row" key={row.id}>
                      {kind === 'subsystems' ? (
                        <>
                          <div role="cell">
                            <strong>{row.name || '系统名称未登记'}</strong>
                            {row.values['备注'] && (
                              <small>{display(row, '备注')}</small>
                            )}
                          </div>
                          <div role="cell" className="resource-code">
                            {display(row, '业务系统parkcode')}
                          </div>
                          <div role="cell">{display(row, '系统分类')}</div>
                          <div role="cell">{display(row, '授权有效期')}</div>
                        </>
                      ) : (
                        <>
                          <div role="cell">
                            <strong>{display(row, '责任类型')}</strong>
                            <small>{display(row, '服务责任编号')}</small>
                          </div>
                          <div role="cell">
                            <span
                              className={
                                'status-pill ' +
                                (row.values['责任状态'] === '服务中'
                                  ? 'active'
                                  : row.values['责任状态'] === '状态待核实'
                                    ? 'pending'
                                    : 'inactive')
                              }
                            >
                              {display(row, '责任状态')}
                            </span>
                          </div>
                          <div role="cell">{period(row)}</div>
                          <div role="cell" className="resource-code">
                            {display(row, '合同号')}
                          </div>
                          <div role="cell">{display(row, '我方责任口径')}</div>
                          <div role="cell">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setSelected(row)}
                              aria-label={
                                '查看服务责任 ' + display(row, '服务责任编号')
                              }
                            >
                              查看
                            </Button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              {kind === 'subsystems' && (
                <p className="resource-footnote">
                  授权日期为空表示尚未登记。解决方案标签沿用底表“系统分类”，不作为软件类型或服务责任依据。
                </p>
              )}
              <div className="resource-pagination">
                <span>共 {result.total ?? result.items.length} 条</span>
                <div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!previous.length || data.isFetching}
                    onClick={() => {
                      setCursor(previous.at(-1));
                      setPrevious((value) => value.slice(0, -1));
                    }}
                  >
                    <ChevronLeft size={14} />
                    上一页
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!result.hasMore || data.isFetching}
                    onClick={() => {
                      setPrevious((value) => [...value, cursor]);
                      setCursor(result.nextCursor);
                    }}
                  >
                    下一页
                    <ChevronRight size={14} />
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <ResourceEmpty kind={kind} />
          )}
        </>
      )}
      {selected && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setSelected(null);
          }}
        >
          <DialogContent className="business-dialog responsibility-dialog">
            <DialogHeader>
              <DialogTitle>
                {display(selected, '责任类型')} ·{' '}
                {display(selected, '服务责任编号')}
              </DialogTitle>
              <DialogDescription>
                服务责任只读档案；未填写的内容不代表默认包含或免费。
              </DialogDescription>
            </DialogHeader>
            <div className="responsibility-detail-body">
              <dl className="details-grid">
                {[
                  '责任状态',
                  '资料核实状态',
                  '合同号',
                  '我方责任口径',
                  '服务开始日期',
                  '服务结束日期',
                  '实际执行方式',
                  '执行服务商',
                ].map((field) => (
                  <div key={field}>
                    <dt>{field}</dt>
                    <dd>{display(selected, field)}</dd>
                  </div>
                ))}
              </dl>
              {[
                '覆盖范围说明',
                '包含服务',
                '不包含事项',
                '费用边界',
                '服务要求',
                '周期服务要求',
                '起算规则',
                '条款依据',
                '终止日期',
                '终止依据',
                '到期衔接状态',
              ].map((field) => (
                <div className="responsibility-detail-field" key={field}>
                  <h3>{field}</h3>
                  <p>{display(selected, field)}</p>
                </div>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
function ResourceEmpty({ kind }: { kind: ProjectResourceKey }) {
  const Icon =
    kind === 'subsystems'
      ? Layers3
      : kind === 'contracts'
        ? FileText
        : ShieldCheck;
  return (
    <div className="empty-state resource-empty">
      <Icon size={32} />
      <h3>
        {kind === 'subsystems'
          ? '暂无关联子系统'
          : kind === 'contracts'
            ? '暂无可打开的关联合同'
            : '暂无匹配的服务责任'}
      </h3>
      <p>
        {kind === 'subsystems'
          ? '当前项目尚未关联系统实例。'
          : kind === 'contracts'
            ? '请在项目—合同关系中登记准确的合同号。'
            : '尚无记录不代表无需服务，也不代表已确认免费保障。'}
      </p>
    </div>
  );
}
