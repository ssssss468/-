import { useMemo, useState } from 'react';
import { Layers3, LoaderCircle, Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import { GridAreaNodes } from './GridAreaNodes';
import { buildGridTree, findGridNode, type GridTreeNode } from './grid-tree';
import { useService } from './service-context';
import './project-grid-sidebar.css';

export default function ProjectGridSidebar({
  selection,
  visible,
  onSelect,
}: {
  selection: GridTreeNode | undefined;
  visible: boolean;
  onSelect: (node: GridTreeNode | undefined) => void;
}) {
  const { demo, version, metadata } = useService();
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(() => new Set<string>());
  const query = useQuery({
    queryKey: ['grid-directory-tree', demo, version],
    queryFn: () => serviceCenter.list('grids', { demo, all: true, pageSize: 50 }),
    enabled: visible && Boolean(metadata.connected),
  });
  const counts = useQuery({
    queryKey: ['project-area-counts', demo, version],
    queryFn: () => serviceCenter.projectAreaCounts(demo),
    enabled: visible && Boolean(metadata.connected),
    staleTime: 60_000,
  });
  const fullTree = useMemo(() => buildGridTree(query.data?.items ?? []), [query.data]);
  const searching = Boolean(search.trim());
  const tree = useMemo(
    () => searching ? buildGridTree(query.data?.items ?? [], search) : fullTree,
    [fullTree, query.data, search, searching],
  );

  return (
    <aside id="project-grid-sidebar" className="grid-area-sidebar project-grid-sidebar" aria-label="行政区域" hidden={!visible}>
      <div className="grid-area-total">
        <strong>行政区域</strong>
        <span>{counts.data ? counts.data.total.toLocaleString() : '—'} 个项目</span>
      </div>
      <div className="search-box">
        <Search size={16} />
        <Input aria-label="搜索行政区域或服务网格" placeholder="搜索行政区域或网格"
          value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>
      <nav aria-label="按服务网格筛选项目">
        <div className={'grid-area-node ' + (selection ? '' : 'selected')}>
          <span className="grid-area-spacer" />
          <button type="button" className="grid-area-label" aria-current={selection ? undefined : 'true'}
            onClick={() => onSelect(undefined)}>
            <Layers3 size={15} /><span>全部项目</span><small>{counts.data?.total.toLocaleString() ?? '—'}</small>
          </button>
        </div>
        {query.isPending && metadata.connected && <p className="small-loading" role="status">
          <LoaderCircle size={15} className="spin" />正在加载行政区域
        </p>}
        {query.error && <div className="project-grid-sidebar-feedback" role="alert">
          <p>{getApiErrorMessage(query.error)}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => query.refetch()}>重试</Button>
        </div>}
        {counts.isPending && metadata.connected && <p className="small-loading" role="status">
          <LoaderCircle size={15} className="spin" />正在统计项目
        </p>}
        {counts.error && <div className="project-grid-sidebar-feedback" role="alert">
          <p>项目数量暂不可用</p>
          <Button type="button" size="sm" variant="outline" onClick={() => counts.refetch()}>重试统计</Button>
        </div>}
        {Boolean(counts.data?.outsideGridTree) && <p className="project-grid-sidebar-feedback">
          其他／未匹配网格：{counts.data?.outsideGridTree.toLocaleString()} 个项目
        </p>}
        {query.data && !tree.length && <p className="project-grid-sidebar-feedback">暂无匹配区域或网格</p>}
        <GridAreaNodes nodes={tree} selected={selection?.id ?? ''} expanded={expanded} searching={searching}
          projectCounts={counts.data?.byNode} countProjects
          select={(id) => onSelect(findGridNode(fullTree, id))}
          toggle={(id) => setExpanded((previous) => {
            const next = new Set(previous);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          })} />
      </nav>
    </aside>
  );
}
