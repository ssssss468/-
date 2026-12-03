import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  ClipboardList,
  ContactRound,
  Grid2X2,
  Headset,
  Layers3,
  LoaderCircle,
  MapPinned,
  PanelLeftClose,
  UsersRound,
  Wrench,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import { ServiceContext } from './service-context';
import './service-center.css';

export default function ServiceCenterApp() {
  const [demo, setDemo] = useState(false);
  const [version, setVersion] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const meta = useQuery({
    queryKey: ['service-center-metadata'],
    queryFn: serviceCenter.metadata,
    staleTime: 60000,
  });
  const navigation = [
    { to: '/directory/parties', title: '运营／使用方', icon: Building2 },
    { to: '/directory/contacts', title: '联系人', icon: ContactRound },
    { to: '/directory/providers', title: '服务商', icon: Wrench },
    { to: '/directory/staff', title: '服务人员', icon: UsersRound },
    { to: '/directory/grids', title: '服务网格', icon: MapPinned },
  ];
  return (
    <ServiceContext.Provider
      value={{
        metadata: meta.data ?? null,
        demo,
        version,
        changed: () => setVersion((v: number) => v + 1),
      }}
    >
      <div
        className={'service-workspace' + (collapsed ? ' compact-sidebar' : '')}
      >
        <aside className="service-sidebar">
          <div className="service-brand">
            <span className="brand-symbol">
              <Headset size={23} />
            </span>
            <div>
              <strong>艾服务</strong>
            </div>
          </div>
          <NavLink
            to="/projects"
            className="service-nav"
            aria-label="项目档案"
            title="项目档案"
          >
            <Layers3 size={18} />
            <span>项目档案</span>
          </NavLink>
          <NavLink
            to="/responsibilities"
            className="service-nav"
            aria-label="服务责任台账"
            title="服务责任台账"
          >
            <ShieldCheck size={18} />
            <span>服务责任台账</span>
          </NavLink>
          <NavLink to="/my-work-orders" className="service-nav" aria-label="我的工单" title="我的工单">
            <ClipboardList size={18} />
            <span>我的工单</span>
          </NavLink>
          <div className="nav-section-label nav-group-gap">基础资料</div>
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className="service-nav"
              aria-label={item.title}
              title={item.title}
            >
              <item.icon size={18} />
              <span>{item.title}</span>
            </NavLink>
          ))}
          <div className="sidebar-bottom">
            {import.meta.env.DEV && (
              <Button variant="ghost" size="sm" onClick={() => setDemo(!demo)}>
                {demo ? '退出演示验证' : '演示验证'}
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              aria-label={collapsed ? '展开导航' : '收起导航'}
              onClick={() => setCollapsed(!collapsed)}
            >
              <PanelLeftClose size={17} />
            </Button>
          </div>
        </aside>
        <main className="service-main">
          <header className="service-topbar">
            <div>
              <Grid2X2 size={15} />
              <strong>艾服务工作台</strong>
            </div>
            <span className="edition-tag">
              {meta.data?.writesEnabled ? '资料管理' : '只读浏览'}
            </span>
          </header>
          {demo && (
            <div className="demo-banner">
              演示验证模式：仅查询演示资料，新增记录也将标记为演示。
            </div>
          )}
          {meta.data?.demoWritesOnly && meta.data.writesEnabled && (
            <div className="demo-banner">
              演示写入验证：仅可保存演示资料，正式记录及其关联禁止修改。
            </div>
          )}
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
              <Outlet />
            </>
          )}
        </main>
      </div>
    </ServiceContext.Provider>
  );
}
