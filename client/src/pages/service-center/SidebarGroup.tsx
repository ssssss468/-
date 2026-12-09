import { useEffect, useId, useState, type ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import './sidebar-groups.css';

export default function SidebarGroup({ title, icon: Icon, active, children }: {
  title: string;
  icon: LucideIcon;
  active: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const id = useId();
  useEffect(() => { if (active) setOpen(true); }, [active]);
  return <section className="service-nav-group" aria-label={title}>
    <button type="button" className="service-nav service-nav-group-toggle" title={title}
      aria-label={title} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      <Icon size={18}/><span>{title}</span><ChevronDown size={15} className={open ? 'group-chevron open' : 'group-chevron'}/>
    </button>
    <div id={id} className="service-nav-children" hidden={!open}>{children}</div>
  </section>;
}
