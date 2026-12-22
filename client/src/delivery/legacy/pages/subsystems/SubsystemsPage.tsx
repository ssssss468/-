import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  BusinessRecord,
  ListQuery,
  ProjectResourceResult,
} from '@shared/api.interface';
import { SOFTWARE_SYSTEM_OPTIONS, SOFTWARE_TYPES_BY_SYSTEM } from '@shared/subsystem-management';
import { display } from '@/pages/service-center/RecordEditor';
import { getApiErrorMessage } from '@/lib/api-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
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
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import SubsystemCreateDialog from './SubsystemCreateDialog';
import ChangeSubsystemProjectDialog from './ChangeSubsystemProjectDialog';
import DeleteSubsystemDialog from './DeleteSubsystemDialog';

const COLUMNS = [
  '子系统编号',
  '子系统名称',
  '关联项目',
  '服务地址',
  '软件系统',
  '车位数',
  '通道数',
  '软件类型',
  '业务系统ParkCode',
  '业务系统名称',
  '创建时间',
  '创建人',
  '操作',
];
const ALL_TYPES = [...new Set(Object.values(SOFTWARE_TYPES_BY_SYSTEM).flat())];
function ProjectLinks({ row }: { row: BusinessRecord }) {
  const value = row.values['所属项目'];
  return Array.isArray(value) && value.length ? (
    <>
      {value.map((id: string, index: number) => (
        <Link className="block text-blue-600" key={id} to={'/projects/' + id}>
          {row.labels['所属项目']?.[index] || '查看项目'}
        </Link>
      ))}
    </>
  ) : (
    <>—</>
  );
}
function CoordinateText({ row }: { row: BusinessRecord }) {
  const longitude = row.values['经度'];
  const latitude = row.values['纬度'];
  if (longitude === '' || longitude === undefined || latitude === '' || latitude === undefined)
    return <>经纬度：—</>;
  return <>经度 {String(longitude)} · 纬度 {String(latitude)}</>;
}
export default function SubsystemsPage() {
  const [input, setInput] = useState('');
  const [projectInput, setProjectInput] = useState('');
  const [filterSystem, setFilterSystem] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [query, setQuery] = useState<ListQuery>({ pageSize: 20 });
  const [previous, setPrevious] = useState<(string | undefined)[]>([]);
  const [detail, setDetail] = useState<BusinessRecord | null>(null);
  const [editing, setEditing] = useState<BusinessRecord | null>(null);
  const [changing, setChanging] = useState<BusinessRecord | null>(null);
  const [deleting, setDeleting] = useState<BusinessRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const data = useQuery({
    queryKey: ['base-subsystem-catalog', query],
    queryFn: async (): Promise<ProjectResourceResult> => {
      const response = await axiosForBackend({
        url: '/api/delivery-migrated/subsystem-management',
        method: 'GET',
        params: query,
      });
      return response.data;
    },
  });
  const typeOptions = filterSystem === 'all'
    ? ALL_TYPES
    : [...(SOFTWARE_TYPES_BY_SYSTEM[filterSystem as keyof typeof SOFTWARE_TYPES_BY_SYSTEM] ?? [])];
  const submit = () => {
    setPrevious([]);
    setQuery({
      pageSize: 20,
      search: input.trim() || undefined,
      projectName: projectInput.trim() || undefined,
      softwareSystem: filterSystem === 'all' ? undefined : filterSystem,
      softwareType: filterType === 'all' ? undefined : filterType,
      status: filterStatus === 'all' ? undefined : filterStatus,
    });
  };
  const resetFilters = () => {
    setInput('');
    setProjectInput('');
    setFilterSystem('all');
    setFilterType('all');
    setFilterStatus('all');
    setPrevious([]);
    setQuery({ pageSize: 20 });
  };
  return (
    <div className="business-page">
      <div className="page-heading">
        <h1>子系统管理</h1>
        <div className="heading-actions">
          {data.data?.total !== undefined && (
            <span>共 {data.data.total.toLocaleString()} 条</span>
          )}
          <Button className="min-h-11 gap-2" onClick={() => setCreating(true)}><Plus className="size-4" aria-hidden />创建子系统</Button>
        </div>
      </div>
      <section className="directory-panel p-5">
        <form
          className="mb-5 grid grid-cols-1 items-end gap-3 md:grid-cols-2 xl:grid-cols-5"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="subsystem-search">关键字</Label>
            <Input
              id="subsystem-search"
              className="h-9 w-full"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="子系统编号、名称、服务地址、软件类型或ParkCode"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="subsystem-project-filter">关联项目</Label>
            <Input
              id="subsystem-project-filter"
              className="h-9 w-full"
              value={projectInput}
              onChange={(event) => setProjectInput(event.target.value)}
              placeholder="输入项目名称"
            />
          </div>
          <div className="space-y-2">
            <Label>软件系统</Label>
            <Select value={filterSystem} onValueChange={(value: string) => {
              setFilterSystem(value);
              setFilterType('all');
            }}>
              <SelectTrigger aria-label="软件系统" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部</SelectItem>
                {SOFTWARE_SYSTEM_OPTIONS.map((value: string) => (
                  <SelectItem key={value} value={value}>{value}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>软件类型</Label>
            <Select value={filterType} onValueChange={setFilterType}>
              <SelectTrigger aria-label="软件类型" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部</SelectItem>
                {typeOptions.map((value: string) => (
                  <SelectItem key={value} value={value}>{value}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>核实状态</Label>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger aria-label="核实状态" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {['all', '待核实', '已核实'].map((value: string) => (
                  <SelectItem key={value} value={value}>
                    {value === 'all' ? '全部' : value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap gap-2 md:col-span-2 xl:col-span-5">
            <Button type="submit" className="h-9">
              查询
            </Button>
            <Button type="button" variant="outline" className="h-9" onClick={resetFilters}>
              重置
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-9"
              disabled={data.isFetching}
              onClick={() => data.refetch()}
            >
              刷新
            </Button>
          </div>
        </form>
        {data.error ? (
          <div role="alert" className="inline-error">
            {getApiErrorMessage(data.error)}
            <Button variant="ghost" onClick={() => data.refetch()}>
              重试
            </Button>
          </div>
        ) : (
          <div className="rounded-lg border border-border/70">
          <Table aria-label="子系统档案清单" className="min-w-[1500px]">
            <TableHeader>
              <TableRow>
                {COLUMNS.map((label: string, index: number) => (
                  <TableHead
                    key={index}
                    className={label === '操作'
                      ? 'sticky right-0 z-20 w-[260px] min-w-[260px] border-l border-border/70 bg-background text-right shadow-[-8px_0_12px_-8px_rgba(15_23_42_0.12)]'
                      : undefined}
                  >
                    {label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.isPending ? (
                Array.from({ length: 5 }, (_v, index: number) => (
                  <TableRow key={index}>
                    {Array.from({ length: COLUMNS.length }, (_c, col: number) => (
                      <TableCell key={col}>
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : data.data?.items.length ? (
                data.data.items.map((row: BusinessRecord) => (
                  <TableRow key={row.id} className="group">
                    <TableCell className="whitespace-nowrap">{display(row, '子系统编号')}</TableCell>
                    <TableCell className="max-w-[240px] whitespace-normal">
                      {String(row.values['子系统名称'] ?? '') || row.name || '—'}
                    </TableCell>
                    <TableCell className="max-w-[220px] whitespace-normal">
                      <ProjectLinks row={row} />
                    </TableCell>
                    <TableCell className="max-w-[260px] whitespace-normal">{display(row, '服务地址')}</TableCell>
                    <TableCell className="whitespace-nowrap">{display(row, '软件系统')}</TableCell>
                    <TableCell>{display(row, '车位数')}</TableCell>
                    <TableCell>{display(row, '通道数')}</TableCell>
                    <TableCell className="whitespace-nowrap">{display(row, '软件类型')}</TableCell>
                    <TableCell className="max-w-[200px] whitespace-normal">{display(row, '业务系统parkcode')}</TableCell>
                    <TableCell className="max-w-[220px] whitespace-normal">{display(row, '业务系统名称')}</TableCell>
                    <TableCell className="whitespace-nowrap">{display(row, '创建时间')}</TableCell>
                    <TableCell className="whitespace-nowrap">{display(row, '创建人')}</TableCell>
                    <TableCell className="sticky right-0 z-10 min-w-[260px] w-[260px] border-l border-border/70 bg-background align-middle whitespace-nowrap shadow-[-8px_0_12px_-8px_rgba(15_23_42_0.12)] transition-colors group-hover:bg-muted/50">
                      <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                        <Button variant="ghost" size="sm" className="px-2" onClick={() => setDetail(row)}>详情</Button>
                        <Button variant="ghost" size="sm" className="px-2" onClick={() => setEditing(row)}>编辑</Button>
                        <Button variant="ghost" size="sm" className="px-2" onClick={() => setChanging(row)}>变更项目</Button>
                        <Button variant="ghost" size="sm" className="px-2 text-destructive hover:text-destructive" onClick={() => setDeleting(row)}>删除</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={COLUMNS.length} className="py-12 text-center">
                    暂无匹配的子系统
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          </div>
        )}
        <div className="directory-pagination">
          <span>第 {previous.length + 1} 页</span>
          <div>
            <Button
              variant="outline"
              disabled={!previous.length || data.isFetching}
              onClick={() => {
                setQuery({ ...query, cursor: previous[previous.length - 1] });
                setPrevious(previous.slice(0, -1));
              }}
            >
              上一页
            </Button>
            <Button
              variant="outline"
              disabled={!data.data?.hasMore || data.isFetching}
              onClick={() => {
                setPrevious([...previous, query.cursor]);
                setQuery({ ...query, cursor: data.data?.nextCursor });
              }}
            >
              下一页
            </Button>
          </div>
        </div>
      </section>
      <Dialog
        open={Boolean(detail)}
        onOpenChange={(open: boolean) => {
          if (!open) setDetail(null);
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{detail ? (String(detail.values['子系统名称'] ?? '') || detail.name || '子系统详情') : '子系统详情'}</DialogTitle>
          </DialogHeader>
          {detail && (
            <dl className="grid grid-cols-2 gap-5">
              <div className="space-y-1">
                <dt className="text-slate-500">子系统编号</dt>
                <dd>{display(detail, '子系统编号')}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-slate-500">子系统名称</dt>
                <dd>{String(detail.values['子系统名称'] ?? '') || detail.name || '—'}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-slate-500">关联项目</dt>
                <dd><ProjectLinks row={detail} /></dd>
              </div>
              <div className="space-y-1">
                <dt className="text-slate-500">服务地址</dt>
                <dd>{display(detail, '服务地址')}</dd>
                <dd className="text-sm text-muted-foreground"><CoordinateText row={detail} /></dd>
              </div>
              <div className="space-y-1">
                <dt className="text-slate-500">软件系统</dt>
                <dd>{display(detail, '软件系统')}</dd>
                <dt className="text-slate-500">车位数</dt><dd>{display(detail, '车位数')}</dd>
                <dt className="text-slate-500">通道数</dt><dd>{display(detail, '通道数')}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-slate-500">软件类型</dt>
                <dd>{display(detail, '软件类型')}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-slate-500">业务系统ParkCode</dt>
                <dd>{display(detail, '业务系统parkcode')}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-slate-500">业务系统名称</dt>
                <dd>{display(detail, '业务系统名称')}</dd>
              </div>
            </dl>
          )}
        </DialogContent>
      </Dialog>
      <SubsystemCreateDialog open={creating} onOpenChange={setCreating} onCreated={result => {
        setInput(result.number);
        setProjectInput('');
        setFilterSystem('all');
        setFilterType('all');
        setFilterStatus('all');
        setPrevious([]);
        setQuery({ pageSize: 20, search: result.number });
      }} />
      {editing && (
        <SubsystemCreateDialog
          key={editing.id}
          open
          record={editing}
          onOpenChange={(open: boolean) => { if (!open) setEditing(null); }}
          onSaved={() => { setEditing(null); void data.refetch(); }}
        />
      )}
      {changing && (
        <ChangeSubsystemProjectDialog
          key={changing.id}
          open
          record={changing}
          onOpenChange={(open: boolean) => { if (!open) setChanging(null); }}
          onSaved={() => { setChanging(null); void data.refetch(); }}
        />
      )}
      {deleting && (
        <DeleteSubsystemDialog
          key={deleting.id}
          open
          record={deleting}
          onOpenChange={(open: boolean) => { if (!open) setDeleting(null); }}
          onDeleted={() => { setDeleting(null); void data.refetch(); }}
        />
      )}
    </div>
  );
}
