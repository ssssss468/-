import { ChevronDown, ChevronRight, Folder, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { GridTreeNode } from './grid-tree';

export function GridAreaNodes({
  nodes,
  selected,
  expanded,
  searching,
  select,
  toggle,
  projectCounts,
  countProjects = false,
}: {
  nodes: GridTreeNode[];
  selected: string;
  expanded: Set<string>;
  searching: boolean;
  select: (id: string) => void;
  toggle: (id: string) => void;
  projectCounts?: Record<string, number>;
  countProjects?: boolean;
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
                <small title={countProjects ? '项目数量' : undefined}>
                  {countProjects ? projectCounts ? (projectCounts[node.id] ?? 0).toLocaleString() : '—'
                    : node.grid ? '' : node.grids.length}
                </small>
              </button>
            </div>
            {node.children.length > 0 && open && (
              <GridAreaNodes
                nodes={node.children}
                selected={selected}
                expanded={expanded}
                searching={searching}
                select={select}
                toggle={toggle}
                projectCounts={projectCounts}
                countProjects={countProjects}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
