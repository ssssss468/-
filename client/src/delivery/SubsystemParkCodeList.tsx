interface SubsystemParkCode {
  id: string;
  name: string;
  parkcode: string | null;
  sourceParkcode?: string | null;
}

/** Current formal codes stay separate from unverified source values. */
export default function SubsystemParkCodeList({ items }: { items: SubsystemParkCode[] }) {
  if (!items.length) return <span>尚未关联子系统</span>;
  return <ul className="space-y-3">{items.map(item => <li key={item.id} className="space-y-1">
    <p className="font-medium">{item.name}</p>
    <p>正式ParkCode　{item.parkcode || '未取得'}</p>
    {item.sourceParkcode && <p className="text-xs text-muted-foreground">来源ParkCode（待核实）　{item.sourceParkcode}</p>}
  </li>)}</ul>;
}
