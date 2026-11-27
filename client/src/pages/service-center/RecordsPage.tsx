import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownWideNarrow,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FileSearch,
  LoaderCircle,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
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
  type BusinessRecord,
  type EntityKey,
  type FieldDefinition,
} from '../../../../shared/api.interface';
import { useService } from './service-context';
import RecordEditor, { display, LinkPicker } from './RecordEditor';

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
  const [city, setCity] = useState('');
  const [grid, setGrid] = useState<string[]>([]);
  const [gridLabels, setGridLabels] = useState<string[]>([]);
  const [owner, setOwner] = useState<string[]>([]);
  const [ownerLabels, setOwnerLabels] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [cursor, setCursor] = useState<string | undefined>();
  const [previous, setPrevious] = useState<(string | undefined)[]>([]);
  const [editing, setEditing] = useState<BusinessRecord | 'new' | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(input.trim()), 350);
    return () => clearTimeout(timer);
  }, [input]);
  useEffect(() => {
    setCursor(undefined);
    setPrevious([]);
  }, [search, status, city, grid, owner, key, demo]);
  useEffect(() => {
    setInput('');
    setStatus('');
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
      owner,
      cursor,
      version,
    ],
    queryFn: () =>
      serviceCenter.list(key, {
        search: search || undefined,
        status: status || undefined,
        city: city || undefined,
        grid: grid[0],
        owner: owner[0],
        cursor,
        demo,
        pageSize: 20,
      }),
    enabled: metadata.connected,
  });
  const stateField: FieldDefinition | undefined = def.fields.find(
    (f: FieldDefinition) =>
      f.key ===
      (projects ? '项目状态' : key === 'providers' ? '准入状态' : '状态'),
  );
  const columns: string[] = projects
    ? ['当前运营／使用方', '默认接单负责人', '所属服务网格', '项目状态']
    : def.columns;
  return (
    <div className="business-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            {projects ? 'PROJECT DIRECTORY' : 'FOUNDATION DIRECTORY'}
          </div>
          <h1>{def.label}</h1>
          <p>{def.description}</p>
        </div>
        <div className="heading-actions">
          {data.data?.total !== undefined && (
            <span className="total-count">
              <strong>{data.data.total.toLocaleString()}</strong> 个
              {projects ? '项目' : '档案'}
            </span>
          )}
          {!def.readOnly && (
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
      <section className="directory-surface">
        <div className="directory-toolbar">
          <div className="search-box">
            <Search size={17} />
            <Input
              aria-label={projects ? '搜索项目名称或地址' : '搜索' + def.label}
              placeholder={
                projects
                  ? '搜索项目名称、详细地址…'
                  : '搜索' + def.label + '名称…'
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
        {filterOpen && (
          <div className="advanced-filters">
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
              }}
            >
              清除筛选
            </Button>
          </div>
        )}
        <div className="list-caption">
          <span>
            <ArrowDownWideNarrow size={14} />
            {projects ? '项目清单' : def.label + '清单'}
          </span>
          <small>
            {def.readOnly ? 'CRM统一维护 · 此处只读' : '点击档案查看详情'}
          </small>
        </div>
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
                    </>
                  )}
                </div>
                {columns.map((field: string) => (
                  <div className="record-cell" key={field}>
                    {field.includes('状态') ? (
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
                    ) : (
                      display(row, field)
                    )}
                  </div>
                ))}
                <ArrowRight className="row-arrow" size={16} />
              </>
            );
            return projects ? (
              <Link
                className="record-row"
                key={row.id}
                to={'/projects/' + row.id}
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
            <p>
              {metadata.connected
                ? '可以调整搜索条件，或建立新的档案。'
                : '连接完成后，这里将显示现有项目和基础资料。'}
            </p>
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
