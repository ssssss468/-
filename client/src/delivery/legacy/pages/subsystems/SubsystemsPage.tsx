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
import { subsystemRecordIdentity } from '@shared/subsystem-display';

const DETAILS = [
  '子系统编号',
  '软件系统',
  '软件类型',
  '解决方案标签',
  '业务系统parkcode',
  '来源parkcode',
  '授权有效期',
  '实例核实状态',
];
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
export default function SubsystemsPage() {
  const [input, setInput] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [query, setQuery] = useState<ListQuery>({ pageSize: 20 });
  const [previous, setPrevious] = useState<(string | undefined)[]>([]);
  const [selected, setSelected] = useState<BusinessRecord | null>(null);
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
  const submit = () => {
    setPrevious([]);
    setQuery({
      pageSize: 20,
      search: input.trim() || undefined,
      status: filterStatus === 'all' ? undefined : filterStatus,
    });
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
          className="mb-5 grid grid-cols-1 items-end gap-3 md:grid-cols-[minmax(220px,1fr)_180px_auto]"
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
              placeholder="子系统编号、软件系统、软件类型或ParkCode"
            />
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
          <div className="flex gap-2">
            <Button type="submit" className="h-9">
              查询
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-9"
              onClick={() => {
                setInput('');
                setFilterStatus('all');
                setPrevious([]);
                setQuery({ pageSize: 20 });
              }}
            >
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
          <Table aria-label="子系统档案清单" className="min-w-[1100px]">
            <TableHeader>
              <TableRow>
                {[
                  '子系统编号／所属项目',
                  '软件系统',
                  '软件类型',
                  'ParkCode',
                  '解决方案',
                  '授权有效期',
                  '核实状态',
                  '',
                ].map((label: string, index: number) => (
                  <TableHead key={index}>{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.isPending ? (
                Array.from({ length: 5 }, (_v, index: number) => (
                  <TableRow key={index}>
                    {Array.from({ length: 8 }, (_c, col: number) => (
                      <TableCell key={col}>
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : data.data?.items.length ? (
                data.data.items.map((row: BusinessRecord) => (
                  <TableRow key={row.id}>
                    <TableCell className="max-w-[310px] whitespace-normal">
                      <strong>{subsystemRecordIdentity(row)}</strong>
                      <ProjectLinks row={row} />
                      {row.name && row.name !== row.values['子系统编号'] && <small className="block text-muted-foreground">历史记录名称　{row.name}</small>}
                    </TableCell>
                    <TableCell>{display(row, '软件系统')}</TableCell>
                    <TableCell>{display(row, '软件类型')}</TableCell>
                    <TableCell className="max-w-[220px] whitespace-normal">
                      {display(row, '业务系统parkcode')}
                      {!row.values['业务系统parkcode'] &&
                        row.values['来源parkcode'] && (
                          <small className="block text-slate-500">
                            来源：{display(row, '来源parkcode')}（待核实）
                          </small>
                        )}
                    </TableCell>
                    <TableCell>{display(row, '解决方案标签')}</TableCell>
                    <TableCell>{display(row, '授权有效期')}</TableCell>
                    <TableCell>{display(row, '实例核实状态')}</TableCell>
                    <TableCell>
                      <Button variant="ghost" onClick={() => setSelected(row)}>
                        查看
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="py-12 text-center">
                    暂无匹配的子系统
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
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
        open={Boolean(selected)}
        onOpenChange={(open: boolean) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{selected ? subsystemRecordIdentity(selected) : '子系统档案'}</DialogTitle>
          </DialogHeader>
          {selected && (
            <dl className="grid grid-cols-2 gap-5">
              {selected.name && selected.name !== selected.values['子系统编号'] && <div>
                <dt className="text-slate-500">历史记录名称</dt>
                <dd>{selected.name}</dd>
              </div>}
              <div>
                <dt className="text-slate-500">所属项目</dt>
                <dd>
                  <ProjectLinks row={selected} />
                </dd>
              </div>
              {DETAILS.map((field: string) => (
                <div key={field}>
                  <dt className="text-slate-500">
                    {field === '来源parkcode'
                      ? '来源ParkCode（待核实）'
                      : field}
                  </dt>
                  <dd>{display(selected, field)}</dd>
                </div>
              ))}
            </dl>
          )}
        </DialogContent>
      </Dialog>
      <SubsystemCreateDialog open={creating} onOpenChange={setCreating} onCreated={result => {
        setInput(result.number);
        setFilterStatus('all');
        setPrevious([]);
        setQuery({ pageSize: 20, search: result.number });
      }} />
    </div>
  );
}
