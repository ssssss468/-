import { useDeliveryAccess } from '../../delivery/DeliveryNavEntry';
import SidebarGroup from './SidebarGroup';
import { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Archive,
  Database,
  FileKey2,
  FolderKanban,
  Building2,
  ClipboardList,
  ContactRound,
  Grid2X2,
  Headset,
  Layers3,
  LoaderCircle,
  MapPinned,
  Menu,
  PanelLeftClose,
  UserCog,
  UsersRound,
  Wrench,
  ShieldCheck,
  Settings2,
} from 'lucide-react';
import type { AdminSection } from '../../../../shared/admin-access';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import { ServiceContext } from './service-context';
import './service-center.css';
import './responsive-layout.css';

export default function ServiceCenterApp() {
  const location = useLocation();
  const delivery = useDeliveryAccess();
  const [version, setVersion] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [navigationOpen, setNavigationOpen] = useState(false);
  useEffect(() => { setNavigationOpen(false); }, [location.pathname]);
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (desktop.matches) setNavigationOpen(false); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);
  const meta = useQuery({
    queryKey: ['service-center-metadata'],
    queryFn: serviceCenter.metadata,
    staleTime: 0,
  });
  const navigation = [
    { to: '/directory/parties', title: '运营／使用方', icon: Building2 },
    { to: '/directory/contacts', title: '联系人', icon: ContactRound },
    { to: '/directory/providers', title: '服务商', icon: Wrench },
    { to: '/directory/staff', title: '服务人员', icon: UsersRound },
    { to: '/directory/grids', title: '服务网格', icon: MapPinned },
  ];
  const allowed = meta.data?.access?.read ?? [];
  const managePermissions = meta.data?.access?.managePermissions === true;
  const sectionByPath = (path: string): AdminSection | undefined => {
    const [, module, entity] = path.split('/');
    if (module === 'directory') return entity as AdminSection;
    if (module === 'work-archive') return 'workArchive';
    if (module === 'projects' || module === 'responsibilities') return module;
    return undefined;
  };
  const current = sectionByPath(location.pathname);
  const canOpenPage = location.pathname === '/delivery/licenses' ? delivery.data?.canManageLicenses === true : location.pathname === '/delivery/subsystems' ? delivery.data?.canManage === true : ['/delivery/roles', '/delivery/permissions'].includes(location.pathname) ? managePermissions : location.pathname.startsWith('/delivery') || (location.pathname === '/permissions' ? managePermissions : current && allowed.includes(current));
  const home = [
    '/projects', '/work-archive', '/responsibilities', ...navigation.map((item) => item.to),
  ].find((path) => allowed.includes(sectionByPath(path)!));
  const sidebar = <>
          <div className="service-brand">
            <span className="brand-symbol">
              <Headset size={23} />
            </span>
            <div>
              <strong>艾服务</strong>
            </div>
          </div>
          <nav aria-label="系统模块" className="service-module-navigation">
            {(allowed.includes('projects') || delivery.data?.canManage) && (
              <SidebarGroup title="项目管理" icon={FolderKanban} active={location.pathname.startsWith('/projects') || ['/delivery/subsystems', '/delivery/licenses'].includes(location.pathname)}>
                {allowed.includes('projects') && <NavLink to="/projects" className="service-nav" title="项目列表" aria-label="项目列表"><Layers3 size={18}/><span>项目列表</span></NavLink>}
                {delivery.data?.canManage && <NavLink to="/delivery/subsystems" className="service-nav" title="子系统管理" aria-label="子系统管理"><Database size={18}/><span>子系统管理</span></NavLink>}
                {delivery.data?.canManageLicenses && <NavLink to="/delivery/licenses" className="service-nav" title="软件授权申请" aria-label="软件授权申请"><FileKey2 size={18}/><span>软件授权申请</span></NavLink>}
              </SidebarGroup>
            )}
            {allowed.includes('responsibilities') && <NavLink to="/responsibilities" className="service-nav" aria-label="服务责任台账" title="服务责任台账"><ShieldCheck size={18}/><span>服务责任台账</span></NavLink>}
            <SidebarGroup title="工单管理" icon={ClipboardList} active={location.pathname.startsWith('/work-archive') || location.pathname.startsWith('/delivery/tickets')}>
              <NavLink to="/my-work-orders" className="service-nav" title="我的工单" aria-label="我的工单"><ClipboardList size={18}/><span>我的工单</span></NavLink>
              {delivery.data && <NavLink to={delivery.data.canManage ? '/delivery/tickets/delivery' : '/delivery/m'} className="service-nav" title="交付工单" aria-label="交付工单"><ClipboardList size={18}/><span>交付工单</span></NavLink>}
              {allowed.includes('workArchive') && <NavLink to="/work-archive" className="service-nav" title="售后工单" aria-label="售后工单"><ClipboardList size={18}/><span>售后工单</span></NavLink>}
            </SidebarGroup>
            {navigation.some((item) => allowed.includes(sectionByPath(item.to)!)) && (
              <SidebarGroup title="档案管理" icon={Archive} active={location.pathname.startsWith('/directory/')}>
                {navigation.filter((item) => allowed.includes(sectionByPath(item.to)!)).map((item) => (
                  <NavLink key={item.to} to={item.to} className="service-nav" aria-label={item.title} title={item.title}>
                    <item.icon size={18}/><span>{item.title}</span>
                  </NavLink>
                ))}
              </SidebarGroup>
            )}
          </nav>
          {managePermissions && <>
            <NavLink to="/permissions" className="service-nav" aria-label="权限配置" title="权限配置">
              <Settings2 size={18} /><span>权限配置</span>
            </NavLink>
            <NavLink to="/delivery/roles" className="service-nav" aria-label="角色管理" title="角色管理">
              <UserCog size={18} /><span>角色管理</span>
            </NavLink>
            <NavLink to="/delivery/permissions" className="service-nav" aria-label="权限管理（交付）" title="权限管理（交付）">
              <ShieldCheck size={18} /><span>权限管理（交付）</span>
            </NavLink>
          </>}
          <div className="sidebar-bottom">
            <Button
              variant="ghost"
              size="icon"
              aria-label={collapsed ? '展开导航' : '收起导航'}
              onClick={() => setCollapsed(!collapsed)}
            >
              <PanelLeftClose size={17} />
            </Button>
          </div>
  </>;
  return (
    <ServiceContext.Provider
      value={{
        metadata: meta.data ?? null,
        demo: false,
        version,
        changed: () => setVersion((v: number) => v + 1),
      }}
    >
      <div
        className={'service-workspace' + (collapsed ? ' compact-sidebar' : '')}
      >
        <aside className="service-sidebar">
          {sidebar}
        </aside>
        <main className="service-main">
          <header className="service-topbar">
            <Sheet open={navigationOpen} onOpenChange={setNavigationOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="service-mobile-navigation" aria-label="打开系统导航">
                  <Menu size={20}/>
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="service-mobile-menu" aria-describedby={undefined}
                onClick={event => { if (event.target instanceof Element && event.target.closest('a')) setNavigationOpen(false); }}>
                <SheetTitle className="sr-only">系统导航</SheetTitle>
                {sidebar}
              </SheetContent>
            </Sheet>
            <div>
              <Grid2X2 size={15} />
              <strong>艾服务工作台</strong>
            </div>
            <span className="edition-tag">
              {meta.data?.writesEnabled ? '资料管理' : meta.data?.responsibilityBatchCreatesEnabled ? '可新增批次责任' : '只读浏览'}
            </span>
          </header>
          {meta.isPending ? (
            <div className="page-loading">
              <LoaderCircle className="spin" />
              正在载入工作台
            </div>
          ) : meta.error ? (
            <div className="connection-panel">
              <h2>工作台暂时无法载入</h2>
              <p>{getApiErrorMessage(meta.error)}</p>
              <Button variant="outline" onClick={() => meta.refetch()}>
                重试
              </Button>
            </div>
          ) : (
            <>
              {!meta.data.connected && (
                <div className="connection-banner">
                  <span className="notice-dot" />
                  <div>
                    <strong>数据连接尚未完成</strong>
                    <span>
                      页面已准备好，完成服务端数据授权后即可查看项目与基础资料。
                    </span>
                  </div>
                </div>
              )}
              {location.pathname === '/' ? <Navigate to={home ?? '/my-work-orders'} replace /> :
                delivery.isPending && ['/delivery/subsystems', '/delivery/licenses'].includes(location.pathname) ? <div className="page-loading">正在核对模块权限</div> : canOpenPage ? <Outlet /> : <section className="connection-panel">
                  <h2>无权访问此页面</h2><p>管理员可在妙搭中配置你的后台角色。</p>
                </section>}
            </>
          )}
        </main>
      </div>
    </ServiceContext.Provider>
  );
}
