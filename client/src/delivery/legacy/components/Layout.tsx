import { NavLink, Outlet } from "react-router-dom";
import { CanRole } from "@lark-apaas/client-toolkit/auth";
import {
  ClipboardList,
  Settings,
  LifeBuoy,
  LayoutDashboard,
  Database,
} from "lucide-react";

import { Skeleton } from "@client/src/delivery/legacy/components/ui/skeleton";

interface NavItem {
  to: string;
  label: string;
  icon: typeof ClipboardList;
  end: boolean;
}

const primaryNavItems: NavItem[] = [
  { to: "/", label: "工作台", icon: LayoutDashboard, end: true },
  { to: "/delivery/projects", label: "项目管理", icon: ClipboardList, end: false },
  { to: "/delivery/tickets", label: "工单管理", icon: LifeBuoy, end: false },
  { to: "/delivery/archives", label: "档案管理", icon: Database, end: false },
];

const settingsNavItem: NavItem = {
  to: "/delivery/settings",
  label: "系统设置",
  icon: Settings,
  end: false,
};

const NavEntry = ({ item }: { item: NavItem }) => {
  const { to, label, icon: Icon, end } = item;
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${
          isActive
            ? "bg-primary/10 font-medium text-primary"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`
      }
    >
      <Icon className="h-4 w-4" />
      {label}
    </NavLink>
  );
};

/** 导航项同构骨架，用于角色加载期间的占位（不做重定向） */
const NavEntrySkeleton = () => (
  <div className="flex items-center gap-2.5 rounded-md px-3 py-2">
    <Skeleton className="h-4 w-4" />
    <Skeleton className="h-4 w-20" />
  </div>
);

const Layout = () => {
  return (
    <div className="flex h-screen w-screen bg-muted/40">
      <aside className="flex w-60 shrink-0 flex-col border-r bg-background">
        <div className="border-b px-5 py-5">
          <h1 className="text-base font-semibold tracking-tight">艾服务系统</h1>
          <p className="mt-1 text-xs text-muted-foreground">工作台 · 项目 · 工单 · 档案</p>
        </div>
        <nav className="flex flex-1 flex-col gap-1 p-3">
          {primaryNavItems.map((item) => (
            item.to === "/delivery/projects" ? <details key="project-management" open><summary className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-muted-foreground"><ClipboardList className="h-4 w-4" />项目管理</summary><div className="ml-5 flex flex-col gap-1 border-l pl-2"><NavEntry item={{to:"/delivery/projects",label:"项目列表",icon:ClipboardList,end:false}}/><CanRole roles={["aiservice_admin","delivery_manager"]}><NavEntry item={{to:"/delivery/subsystems",label:"子系统管理",icon:Database,end:false}}/><NavEntry item={{to:"/delivery/licenses",label:"软件授权申请",icon:ClipboardList,end:false}}/></CanRole></div></details> : item.to === "/delivery/tickets" ? <details key={item.to} open className="rounded-md">
              <summary className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-muted-foreground"><LifeBuoy className="h-4 w-4" />工单管理</summary>
              <div className="ml-5 flex flex-col gap-1 border-l pl-2">
                <NavEntry item={{to:"/delivery/tickets/survey",label:"勘察工单",icon:ClipboardList,end:false}} />
                <NavEntry item={{to:"/delivery/tickets/delivery",label:"交付工单",icon:ClipboardList,end:false}} />
                <NavEntry item={{to:"/delivery/tickets/aftersales",label:"售后工单",icon:ClipboardList,end:false}} />
              </div>
            </details> : <NavEntry key={item.to} item={item} />
          ))}
          <CanRole roles={["aiservice_admin"]} fallback={<NavEntrySkeleton />}>
            <NavEntry item={{to:"/delivery/review-scenes",label:"评审场景",icon:ClipboardList,end:false}}/><NavEntry item={settingsNavItem} />
          </CanRole>
        </nav>
      </aside>
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
};

export default Layout;
