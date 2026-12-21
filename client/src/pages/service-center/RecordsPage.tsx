import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FileSearch,
  LoaderCircle,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import {
  isEntityKey,
  AFTER_SALES_OWNER_LABELS,
  projectGridSourceId,
  type BusinessRecord,
  type EntityKey,
  type FieldDefinition,
} from '@shared/api.interface';
import { useService } from './service-context';
import RecordEditor, { display, LinkPicker } from './RecordEditor';
import DispatchOwner from './DispatchOwner';
import ProjectGridSidebar from './ProjectGridSidebar';
import type { GridTreeNode } from './grid-tree';

export default function RecordsPage({
  projects = false,
}: {
  projects?: boolean;
}) {
  const params = useParams();
  const key: EntityKey = projects
    ? 'projects'
    : isEntityKey(params.entity ?? '')
      ? (params.entity as EntityKey)
      : 'parties';
  const { metadata, demo, version } = useService();
  const def = metadata.entities.find((item) => item.key === key);
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [responsibility, setResponsibility] = useState('');
  const [city, setCity] = useState('');
  const [grid, setGrid] = useState<string[]>([]);
  const [gridLabels, setGridLabels] = useState<string[]>([]);
  const [owner, setOwner] = useState<string[]>([]);
  const [ownerLabels, setOwnerLabels] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [gridSidebarOpen, setGridSidebarOpen] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches,
  );
  const [gridArea, setGridArea] = useState<GridTreeNode>();
  const [cursor, setCursor] = useState<string | undefined>();
  const [previous, setPrevious] = useState<(string | undefined)[]>([]);
  const [editing, setEditing] = useState<BusinessRecord | 'new' | null>(null);
  const canViewGridSidebar = projects && metadata.access?.read.includes('grids');
  const showGridSidebar = canViewGridSidebar && gridSidebarOpen;
  const areaGridIds = canViewGridSidebar ? gridArea?.grids.map(projectGridSourceId).filter(Boolean).join(',') : undefined;
  const selectGridArea = (node: GridTreeNode | undefined) => {
    setGridArea(node);
    setCursor(undefined);
    setPrevious([]);
  };
  useEffect(() => {
    const timer = setTimeout(() => setSearch(input.trim()), 350);
    return () => clearTimeout(timer);
  }, [input]);
  useEffect(() => {
    setCursor(undefined);
    setPrevious([]);
  }, [search, status, city, grid, owner, responsibility, key, demo]);
  useEffect(() => {
    setInput('');
    setStatus('');
    setResponsibility('');
    setCity('');
    setGrid([]);
    setOwner([]);
    setGridLabels([]);
    setOwnerLabels([]);
  }, [key]);
  const data = useQuery({
    queryKey: [
      'records',
      key,
      demo,
      search,
      status,
      city,
      grid,
      areaGridIds,
      owner,
      responsibility,
      cursor,
      version,
    ],
    queryFn: () =>
      serviceCenter.list(key, {
        search: search || undefined,
        status: status || undefined,
        city: city || undefined,
        grid: grid[0],
        gridIds: areaGridIds,
        owner: owner[0],
        responsibility: projects ? responsibility || undefined : undefined,
        cursor,
        demo,
        pageSize: 20,
      }),
    enabled: metadata.connected,
  });
  const staffIdsKey = key === 'staff'
    ? (data.data?.items ?? []).map((row: BusinessRecord) => row.id).join(',')
    : '';
  const staffRoles = useQuery({
    queryKey: ['staff-role-names', staffIdsKey],
    queryFn: async (): Promise<Record<string, string[]>> => {
      const response = await axiosForBackend<Record<string, string[]>>({
        url: '/api/delivery-migrated/internal-staff/roles',
        method: 'GET',
        params: { staffIds: staffIdsKey },
      });
      if (response.status >= 400) throw new Error('角色读取失败');
      return response.data ?? {};
    },
    enabled: key === 'staff' && staffIdsKey.length > 0,
    retry: false,
  });
  const staffRoleMap: Record<string, string[]> = staffRoles.data ?? {};
  const stateField: FieldDefinition | undefined = def.fields.find(
    (f: FieldDefinition) =>
      f.key ===
      (projects ? '项目状态' : key === 'providers' ? '准入状态' : '状态'),
  );
  const baseColumns: string[] = projects
    ? ['当前运营／使用方', '实际接单负责人', '默认接单负责人', '所属服务网格', '项目状态']
    : def.columns;
  const columns: string[] = !projects && key === 'staff'
    ? [...baseColumns, '角色']
    : baseColumns;
  return (
    <div className="business-page">
      <div className="page-heading">
        <div>
          <h1>{def.label}</h1>
        </div>
        <div className="heading-actions">
          {canViewGridSidebar && <Button type="button" variant="outline" aria-expanded={Boolean(showGridSidebar)}
            aria-controls="project-grid-sidebar" onClick={() => setGridSidebarOpen((open) => !open)}>
            {showGridSidebar ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
            {showGridSidebar ? '隐藏行政区域' : '显示行政区域'}
          </Button>}
          {data.data?.total !== undefined && (
            <span className="total-count">
              <strong>{data.data.total.toLocaleString()}</strong> 个
              {projects ? '项目' : '档案'}
            </span>
          )}
          {!def.readOnly && metadata.writesEnabled && (
            <Button
              onClick={() => setEditing('new')}
              disabled={!metadata.writesEnabled}
            >
              <Plus size={16} />
              新增{projects ? '项目' : def.label}
            </Button>
          )}
        </div>
      </div>
      <div className={showGridSidebar ? 'project-grid-workspace' : undefined}>
      {canViewGridSidebar && <ProjectGridSidebar selection={gridArea} visible={Boolean(showGridSidebar)} onSelect={selectGridArea} />}
      <section className="directory-surface">
        <div className="directory-toolbar">
          <div className="search-box">
            <Search size={17} />
            <Input
              aria-label={projects ? '搜索项目名称、地址或合同号' : key === 'contacts' ? '搜索联系人姓名或手机号' : '搜索' + def.label}
              placeholder={
                projects
                  ? '搜索项目名称、地址或完整合同号…'
                  : key === 'contacts' ? '搜索姓名或手机号…' : '搜索' + def.label + '名称…'
              }
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
          </div>
          <div className="toolbar-right">
            {stateField && (
              <Select
                value={status || '__all'}
                onValueChange={(value: string) =>
                  setStatus(value === '__all' ? '' : value)
                }
              >
                <SelectTrigger className="status-select" aria-label="筛选状态">
                  <SelectValue placeholder="全部状态" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all">全部状态</SelectItem>
                  {stateField.options?.map((option: string) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {projects && (
              <Button
                variant="outline"
                onClick={() => setFilterOpen(!filterOpen)}
              >
                <SlidersHorizontal size={15} />
                筛选
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              aria-label="刷新资料"
              onClick={() => data.refetch()}
              disabled={!metadata.connected}
            >
              <RefreshCw size={16} className={data.isFetching ? 'spin' : ''} />
            </Button>
          </div>
        </div>
        {canViewGridSidebar && gridArea && (
          <div className="project-grid-selection">
            <span>行政区域／网格 · <strong>{gridArea.label}</strong></span>
            <Button type="button" variant="ghost" size="sm" onClick={() => selectGridArea(undefined)}>清除区域筛选</Button>
          </div>
        )}
        {filterOpen && (
          <div className="advanced-filters">
            <label>
              售后责任归属
              <Select value={responsibility || '__all'} onValueChange={(value) => setResponsibility(value === '__all' ? '' : value)}>
                <SelectTrigger aria-label="筛选售后责任归属"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all">全部归属</SelectItem>
                  {Object.entries(AFTER_SALES_OWNER_LABELS).map(([value, label]) => <SelectItem value={value} key={value}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
            </label>
            <label>
              城市
              <Input
                aria-label="筛选城市"
                value={city}
                onChange={(event) => setCity(event.target.value)}
                placeholder="输入城市"
              />
            </label>
            <label>
              服务网格
              <LinkPicker
                target="grids"
                label="筛选服务网格"
                value={grid}
                labels={gridLabels}
                onChange={(ids, labels) => {
                  setGrid(ids);
                  setGridLabels(labels);
                }}
              />
            </label>
            <label>
              默认接单负责人
              <LinkPicker
                target="staff"
                label="筛选默认接单负责人"
                value={owner}
                labels={ownerLabels}
                onChange={(ids, labels) => {
                  setOwner(ids);
                  setOwnerLabels(labels);
                }}
              />
            </label>
            <Button
              variant="ghost"
              onClick={() => {
                setCity('');
                setGrid([]);
                setGridLabels([]);
                setOwner([]);
                setOwnerLabels([]);
                setStatus('');
                setResponsibility('');
                selectGridArea(undefined);
              }}
            >
              清除筛选
            </Button>
          </div>
        )}
        <div
          className={
            'records-grid ' + (projects ? 'project-grid' : 'foundation-grid')
          }
          style={{ '--column-count': columns.length } as React.CSSProperties}
        >
          <div className="records-header">
            <span>{projects ? '项目 / 地址' : def.nameField}</span>
            {columns.map((field: string) => (
              <span key={field}>{field}</span>
            ))}
            <span />
          </div>
          {data.data?.items.map((row: BusinessRecord) => {
            const rowRoles: string[] = staffRoleMap[row.id] ?? [];
            const content = (
              <>
                <div className="record-primary">
                  <strong>{row.name}</strong>
                  {projects && (
                    <>
                      <small>
                        <MapPin size={12} />
                        {display(row, '详细地址')}
                      </small>
                      <span className="record-code">
                        {display(row, '项目编号')}
                      </span>
                      <small>售后：{AFTER_SALES_OWNER_LABELS[display(row, '接单责任归属')] ?? '待核实'}
                        {display(row, '接单责任归属') === '服务商负责' && display(row, '售后负责经销商') !== '—' ? ' · ' + display(row, '售后负责经销商') : ''}
                      </small>
                    </>
                  )}
                </div>
                {columns.map((field: string) => (
                  <div className="record-cell" key={field}>
                    {projects && field === '实际接单负责人' ? (
                      <DispatchOwner record={row} />
                    ) : field.includes('状态') ? (
                      <span
                        className={
                          'status-pill ' +
                          (display(row, field).includes('核实')
                            ? 'pending'
                            : display(row, field).includes('停')
                              ? 'inactive'
                              : 'active')
                        }
                      >
                        {display(row, field)}
                      </span>
                    ) : field === '当前运营／使用方' ? (
                      row.labels[field]?.join('、') || (
                        <span className="missing-value">待补充</span>
                      )
                    ) : key === 'staff' && field === '角色' ? (
                      rowRoles.length ? (
                        <span className="flex flex-wrap gap-1">
                          {rowRoles.map((roleName: string) => (
                            <Badge key={roleName} variant="secondary">{roleName}</Badge>
                          ))}
                        </span>
                      ) : (
                        '—'
                      )
                    ) : (
                      display(row, field)
                    )}
                  </div>
                ))}
                <ArrowRight className="row-arrow" size={16} />
              </>
            );
            return projects || key === 'parties' || key === 'contacts' || key === 'providers' ? (
              <Link
                className="record-row"
                key={row.id}
                to={projects ? '/projects/' + row.id : '/directory/' + key + '/' + row.id}
              >
                {content}
              </Link>
            ) : (
              <button
                className="record-row"
                key={row.id}
                onClick={() => setEditing(row)}
              >
                {content}
              </button>
            );
          })}
        </div>
        {data.isFetching && !data.data && metadata.connected && (
          <div className="empty-state">
            <LoaderCircle className="spin" size={25} />
            <h3>正在查询资料</h3>
          </div>
        )}
        {data.error && (
          <div className="empty-state error-state">
            <FileSearch size={30} />
            <h3>资料暂时无法加载</h3>
            <p>{getApiErrorMessage(data.error)}</p>
            <Button variant="outline" onClick={() => data.refetch()}>
              重新加载
            </Button>
          </div>
        )}
        {!data.error && !data.isFetching && !data.data?.items.length && (
          <div className="empty-state">
            <FileSearch size={34} />
            <h3>{metadata.connected ? '暂无匹配资料' : '等待连接项目资料'}</h3>
          </div>
        )}
        <div className="directory-pagination">
          <span>
            {data.data?.total !== undefined
              ? '共 ' + data.data.total.toLocaleString() + ' 条'
              : '每次显示20条'}
            <i />第 {previous.length + 1} 页
          </span>
          <div>
            <Button
              variant="outline"
              size="sm"
              disabled={!previous.length || data.isFetching}
              onClick={() => {
                const last = previous[previous.length - 1];
                setPrevious(previous.slice(0, -1));
                setCursor(last);
              }}
            >
              <ChevronLeft size={15} />
              上一页
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!data.data?.hasMore || data.isFetching}
              onClick={() => {
                setPrevious([...previous, cursor]);
                setCursor(data.data.nextCursor);
              }}
            >
              下一页
              <ChevronRight size={15} />
            </Button>
          </div>
        </div>
      </section>
      </div>
      {editing && (
        <RecordEditor
          entity={key}
          record={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => data.refetch()}
        />
      )}
    </div>
  );
}
