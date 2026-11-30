import type { BusinessRecord } from '../../../../shared/api.interface';

export interface GridTreeNode {
  id: string;
  label: string;
  children: GridTreeNode[];
  grids: BusinessRecord[];
  grid?: BusinessRecord;
}
const regionFields = ['省', '市', '区／县', '所属镇街'];
export function buildGridTree(
  grids: BusinessRecord[],
  search = '',
): GridTreeNode[] {
  const roots: GridTreeNode[] = [];
  const byPath = new Map<string, GridTreeNode>();
  const term: string = search.trim().toLocaleLowerCase();
  for (const grid of grids) {
    const searchable: string = [
      grid.name,
      ...regionFields.map((field: string) => String(grid.values[field] ?? '')),
      ...(grid.labels['网格负责人'] ?? []),
    ]
      .join(' ')
      .toLocaleLowerCase();
    if (term && !searchable.includes(term)) continue;
    const path: string[] = regionFields
      .map((field: string) => String(grid.values[field] ?? '').trim())
      .filter(Boolean);
    if (!grid.values['省']) path.unshift('行政区域待补充');
    let siblings: GridTreeNode[] = roots;
    const prefix: string[] = [];
    for (const label of path) {
      prefix.push(label);
      const id: string = 'area:' + JSON.stringify(prefix);
      let node: GridTreeNode | undefined = byPath.get(id);
      if (!node) {
        node = { id, label, children: [], grids: [] };
        byPath.set(id, node);
        siblings.push(node);
      }
      node.grids.push(grid);
      siblings = node.children;
    }
    siblings.push({
      id: 'grid:' + grid.id,
      label: grid.name,
      children: [],
      grids: [grid],
      grid,
    });
  }
  const sort = (nodes: GridTreeNode[]): void => {
    nodes.sort(
      (a: GridTreeNode, b: GridTreeNode) =>
        a.label.localeCompare(b.label, 'zh-CN') || a.id.localeCompare(b.id),
    );
    nodes.forEach((node: GridTreeNode) => sort(node.children));
  };
  sort(roots);
  return roots;
}
export function findGridNode(
  nodes: GridTreeNode[],
  id: string,
): GridTreeNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found: GridTreeNode | undefined = findGridNode(node.children, id);
    if (found) return found;
  }
  return undefined;
}
