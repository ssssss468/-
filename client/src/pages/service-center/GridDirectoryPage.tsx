import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronRight,
  Folder,
  MapPin,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import type { BusinessRecord } from '../../../../shared/api.interface';
import { useService } from './service-context';
import { buildGridTree, findGridNode, type GridTreeNode } from './grid-tree';
import { display } from './RecordEditor';
import ProjectGridPanel from './ProjectGridPanel';
import DispatchOwner from './DispatchOwner';

function AreaNodes({
  nodes,
  selected,
  expanded,
  searching,
  select,
  toggle,
}: {
  nodes: GridTreeNode[];
  selected: string;
  expanded: Set<string>;
  searching: boolean;
  select: (id: string) => void;
  toggle: (id: string) => void;
}) {
  return (
    <ul className="grid-area-branches">
      {nodes.map((node: GridTreeNode) => {
        const expansionKey: string = searching ? 'search:' + node.id : node.id;
        const open: boolean = searching
          ? !expanded.has(expansionKey)
          : expanded.has(expansionKey);
        return (
          <li key={node.id}>
            <div
              className={
                'grid-area-node ' + (selected === node.id ? 'selected' : '')
              }
            >
              {node.children.length ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={(open ? '收起 ' : '展开 ') + node.label}
                  aria-expanded={open}
                  onClick={() => toggle(expansionKey)}
                >
                  {open ? (
                    <ChevronDown size={15} />
                  ) : (
                    <ChevronRight size={15} />
                  )}
                </Button>
              ) : (
                <span className="grid-area-spacer" />
              )}
              <button
                className="grid-area-label"
                aria-current={selected === node.id ? 'true' : undefined}
                onClick={() => select(node.id)}
              >
                {node.grid ? <MapPin size={15} /> : <Folder size={15} />}
                <span>{node.label}</span>
                <small>{node.grid ? '' : node.grids.length}</small>
              </button>
            </div>
            {node.children.length > 0 && open && (
              <AreaNodes
                nodes={node.children}
                selected={selected}
                expanded={expanded}
                searching={searching}
                select={select}
                toggle={toggle}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

function GridProjects({ gridId, demo }: { gridId: string; demo: boolean }) {
  const [cursor, setCursor] = useState<string>();
  const [previous, setPrevious] = useState<(string | undefined)[]>([]);
  const query = useQuery({
    queryKey: ['grid-projects', gridId, cursor, demo],
    queryFn: () =>
      serviceCenter.list('projects', {
        grid: gridId,
        cursor,
        demo,
        pageSize: 20,
      }),
  });
  return (
    <section className="grid-linked-projects" aria-label="网格关联项目">
      <div className="section-heading">
        <h2>
          关联项目{' '}
          {query.data?.total !== undefined && (
            <span className="resource-count">{query.data.total}</span>
          )}
        </h2>
      </div>
      {query.isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }, (_: unknown, index: number) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </div>
      ) : query.error ? (
        <div role="alert">
          <p>{getApiErrorMessage(query.error)}</p>
          <Button variant="outline" onClick={() => query.refetch()}>
            重新加载项目
          </Button>
        </div>
      ) : query.data.items.length ? (
        <div className="grid-project-list">
          {query.data.items.map((row: BusinessRecord) => (
            <Link
              key={row.id}
              to={'/projects/' + row.id}
              className="grid-project-link"
            >
              <div>
                <strong>{row.name}</strong>
                <small>{display(row, '详细地址')}</small>
              </div>
              <DispatchOwner record={row} />
              <ChevronRight size={16} />
            </Link>
          ))}
        </div>
      ) : (
        <p className="compact-empty">暂无关联项目</p>
      )}
      <div className="directory-pagination">
        <span>第 {previous.length + 1} 页</span>
        <div>
          <Button
            variant="outline"
            size="sm"
            disabled={!previous.length || query.isFetching}
            onClick={() => {
              setCursor(previous.at(-1));
              setPrevious(previous.slice(0, -1));
            }}
          >
            上一页
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!query.data?.hasMore || query.isFetching}
            onClick={() => {
              setPrevious([...previous, cursor]);
              setCursor(query.data.nextCursor);
            }}
          >
            下一页
          </Button>
        </div>
      </div>
    </section>
  );
}

export default function GridDirectoryPage() {
  const { demo, version } = useService();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const query = useQuery({
    queryKey: ['grid-directory-tree', demo, version],
    queryFn: () =>
      serviceCenter.list('grids', { demo, all: true, pageSize: 50 }),
  });
  const tree: GridTreeNode[] = useMemo(
    () => buildGridTree(query.data?.items ?? [], search),
    [query.data, search],
  );
  const selected: GridTreeNode | undefined =
    findGridNode(tree, selectedId) ?? tree[0];
  return (
    <div className="business-page">
      <div className="page-heading">
        <div>
          <h1>服务网格</h1>
        </div>
        <Button
          variant="ghost"
          aria-label="刷新服务网格"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
        >
          <RefreshCw size={16} />
        </Button>
      </div>
      <div className="grid-directory-layout">
        <aside className="grid-area-sidebar">
          <div className="search-box">
            <Search size={16} />
            <Input
              aria-label="搜索区域或网格员"
              placeholder="搜索区域、网格或网格员"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="grid-area-total">
            行政区域 <span>{query.data?.total ?? 0} 个网格</span>
          </div>
          {query.isPending ? (
            <div className="p-4 space-y-3">
              {Array.from({ length: 7 }, (_: unknown, index: number) => (
                <Skeleton key={index} className="h-6 w-full" />
              ))}
            </div>
          ) : (
            <nav aria-label="行政区域网格导航">
              <AreaNodes
                nodes={tree}
                selected={selected?.id ?? ''}
                expanded={expanded}
                searching={Boolean(search.trim())}
                select={setSelectedId}
                toggle={(id: string) =>
                  setExpanded((current: Set<string>) => {
                    const next = new Set(current);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  })
                }
              />
            </nav>
          )}
        </aside>
        <main className="grid-area-detail">
          {query.error ? (
            <div role="alert">
              <p>{getApiErrorMessage(query.error)}</p>
              <Button variant="outline" onClick={() => query.refetch()}>
                重新加载网格
              </Button>
            </div>
          ) : query.isPending ? (
            <Skeleton className="h-64 w-full" />
          ) : !selected ? (
            <p className="compact-empty">暂无匹配网格</p>
          ) : selected.grid ? (
            <>
              <ProjectGridPanel
                key={selected.grid.id + version}
                gridIds={[selected.grid.id]}
              />
              <GridProjects
                key={selected.grid.id + String(demo)}
                gridId={selected.grid.id}
                demo={demo}
              />
            </>
          ) : (
            <>
              <div className="section-heading">
                <h2>{selected.label}</h2>
                <span>{selected.grids.length} 个网格</span>
              </div>
              <div className="area-grid-cards">
                {selected.grids.map((row: BusinessRecord) => (
                  <button
                    key={row.id}
                    className="area-grid-card"
                    onClick={() => setSelectedId('grid:' + row.id)}
                  >
                    <MapPin size={18} />
                    <div>
                      <strong>{row.name}</strong>
                      <span>{display(row, '网格负责人')}</span>
                    </div>
                    <span
                      className={
                        'status-pill ' +
                        (row.values['状态'] === '停用' ? 'inactive' : 'active')
                      }
                    >
                      {display(row, '状态')}
                    </span>
                    <ChevronRight size={16} />
                  </button>
                ))}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
