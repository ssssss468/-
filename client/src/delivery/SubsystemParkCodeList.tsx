import { subsystemIdentity } from '@shared/subsystem-display';
import { subsystemChannelVisible } from '@shared/subsystem-management';

interface SubsystemParkCode {
  id: string;
  name: string;
  channelCount?: number | null;
  parkingSpaceCount?: number | null;
  number?: string;
  softwareSystem?: string;
  systemSoftware?: string;
  parkcode: string | null;
  sourceParkcode?: string | null;
}

/** Current formal codes stay separate from unverified source values. */
export default function SubsystemParkCodeList({ items }: { items: SubsystemParkCode[] }) {
  if (!items.length) return <span>尚未关联子系统</span>;
  return <ul className="space-y-3">{items.map(item => <li key={item.id} className="space-y-1">
    <p className="font-medium">{subsystemIdentity(item)}</p>
    {(item.softwareSystem || item.systemSoftware) && <p>{[item.softwareSystem, item.systemSoftware].filter(Boolean).join(' · ')}</p>}
    {item.name && item.name !== item.number && <p className="text-xs text-muted-foreground">子系统名称　{item.name}</p>}
    {item.parkingSpaceCount != null && <p>车位数　{item.parkingSpaceCount}</p>}
    {subsystemChannelVisible(item.softwareSystem) && item.channelCount != null && <p>通道数　{item.channelCount}</p>}
    <p>正式ParkCode　{item.parkcode || '未取得'}</p>
    {item.sourceParkcode && <p className="text-xs text-muted-foreground">来源ParkCode（待核实）　{item.sourceParkcode}</p>}
  </li>)}</ul>;
}
