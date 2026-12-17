import { ArrowRight, ClipboardList, FilePlus2, LogIn, LogOut } from 'lucide-react';
import { useEmployeeAccount } from '@/employee-auth/EmployeeAccountContext';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import './legacy/pages/m/mobile.css';

export default function MobileClientEntryPage() {
  const account = useEmployeeAccount();
  const identity = useQuery({
    queryKey: ['mobile-work-context'],
    queryFn: async () => (await http.get<{ canManage: boolean }>('/api/delivery-migrated/mobile-work/context')).data,
    retry: false, staleTime: 0, gcTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: 'always',
  });
  const manages = identity.isSuccess && !identity.isFetching && identity.data.canManage;
  return (
    <main className="delivery-mobile mx-auto min-h-dvh max-w-xl bg-slate-50">
      <header className="px-2 pb-8 pt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">工单服务</h1>
          {account && <div className="flex flex-wrap gap-2" aria-label="账号操作">
            <Button type="button" variant="outline" className="min-h-11" disabled={account.busy} onClick={account.login}>
              <LogIn className="size-4" aria-hidden="true" />账号登录
            </Button>
            <Button type="button" variant="ghost" className="min-h-11" disabled={account.busy} onClick={() => void account.logout()}>
              <LogOut className="size-4" aria-hidden="true" />{account.busy ? '正在退出…' : '退出账号'}
            </Button>
          </div>}
        </div>
        {account?.error && <p role="alert" className="mt-3 text-sm text-destructive">{account.error}</p>}
        <p className="mt-3 text-base text-muted-foreground">{manages ? '创建服务工单，查看和管理全部工单。' : '创建服务工单，查看和办理我的工单。'}</p>
      </header>
      <nav aria-label="客户端入口" className="space-y-4">
        <Link to="/delivery/m/create" className="flex min-h-28 items-center gap-4 rounded-2xl border border-border bg-background p-5 text-foreground shadow-sm transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-primary"><FilePlus2 className="size-6" aria-hidden /></span>
          <span className="min-w-0 flex-1"><span className="block text-lg font-semibold">创建工单</span><span className="mt-1 block text-sm text-muted-foreground">填写服务信息，提交新工单</span></span>
          <ArrowRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
        <Link to="/delivery/m" className="flex min-h-28 items-center gap-4 rounded-2xl border border-border bg-background p-5 text-foreground shadow-sm transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-primary"><ClipboardList className="size-6" aria-hidden /></span>
          <span className="min-w-0 flex-1"><span className="block text-lg font-semibold">{manages ? '全部工单' : '我的工单'}</span><span className="mt-1 block text-sm text-muted-foreground">{manages ? '查看全部工单，编辑和管理工单' : '查看本人任务，继续办理工单'}</span></span>
          <ArrowRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      </nav>
    </main>
  );
}
