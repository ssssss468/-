import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { Button } from '@client/src/components/ui/button';
import { Skeleton } from '@client/src/components/ui/skeleton';
import type {
  LicenseConfiguration,
  LicenseDetailData,
  LicenseItem,
} from '@shared/delivery-source/license.interface';
import LicenseCreateForm from '../../licenses/LicenseCreateForm';
import LicenseMobileDetail from './LicenseMobileDetail';
import LicenseMobileList from './LicenseMobileList';
import {
  licenseMobileEditValues,
  readLicenseMobileError,
} from './license-mobile-utils';
import './license-mobile.css';

type LicenseScreen =
  | { kind: 'list' }
  | { kind: 'create' }
  | { kind: 'edit'; detail: LicenseDetailData }
  | { kind: 'detail'; row: LicenseItem };

function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-11 w-full rounded-md" />
      <div className="license-mobile-card space-y-3 p-4">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
      <div className="license-mobile-card space-y-3 p-4">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    </div>
  );
}

export default function LicenseMobilePage() {
  const [screen, setScreen] = useState<LicenseScreen>({ kind: 'list' });
  const [refreshToken, setRefreshToken] = useState(0);

  const access = useQuery({
    queryKey: ['delivery-access'],
    queryFn: async () => {
      const response = await http.get<{ canManageLicenses: boolean }>('/api/delivery-migrated/access');
      if (response.status === 403) throw new Error('当前账号无软件授权申请权限');
      return response.data;
    },
    retry: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });

  const allowed = access.data?.canManageLicenses === true;

  const config = useQuery({
    queryKey: ['mobile-license-config'],
    queryFn: async () => {
      const response = await http.get<LicenseConfiguration>('/api/delivery-migrated/software-licenses/configuration');
      if (response.status === 403) throw new Error('当前账号无软件授权申请权限');
      return response.data;
    },
    enabled: allowed,
    retry: false,
    refetchOnMount: 'always',
  });

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [screen.kind, screen.kind === 'detail' ? screen.row.id : screen.kind === 'edit' ? screen.detail.id : '']);

  const backToStart = (
    <Button asChild variant="ghost" size="icon" aria-label="返回客户端首页">
      <Link to="/delivery/m/start"><ArrowLeft className="size-5" aria-hidden /></Link>
    </Button>
  );
  const backToList = (
    <Button type="button" variant="ghost" size="icon" aria-label="返回申请列表" onClick={() => setScreen({ kind: 'list' })}>
      <ArrowLeft className="size-5" aria-hidden />
    </Button>
  );

  return (
    <main className="delivery-mobile license-mobile mx-auto min-h-dvh max-w-xl bg-slate-50">
      {screen.kind === 'detail' ? (
        <LicenseMobileDetail
          row={screen.row}
          onBack={() => setScreen({ kind: 'list' })}
          onChanged={() => setRefreshToken(value => value + 1)}
          onEdit={detail => setScreen({ kind: 'edit', detail })}
        />
      ) : (
        <>
          <header className="mb-4 flex items-center gap-2">
            {screen.kind === 'list' ? backToStart : backToList}
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">软件授权申请手机端</p>
              <h1 className="truncate text-lg font-semibold">
                {screen.kind === 'list' ? '软件授权申请' : screen.kind === 'edit' ? '修改软件授权申请' : '发起软件授权申请'}
              </h1>
            </div>
          </header>

          {access.isPending ? (
            <PageSkeleton />
          ) : access.isError ? (
            <div className="license-mobile-card space-y-3 p-6 text-center">
              <p role="alert" className="text-sm text-destructive">
                {readLicenseMobileError(access.error, '无法确认软件授权申请权限，请稍后重试')}
              </p>
              <Button type="button" variant="outline" size="sm" onClick={() => void access.refetch()}>
                重新加载
              </Button>
            </div>
          ) : !allowed ? (
            <section className="license-mobile-card space-y-3 p-6 text-center">
              <span className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <LockKeyhole className="size-6" aria-hidden />
              </span>
              <h2 className="text-base font-semibold">当前账号无软件授权申请权限</h2>
              <p className="text-sm text-muted-foreground">
                请联系管理员为当前账号开通软件授权申请权限后再使用手机端入口。
              </p>
              <Button asChild variant="outline" className="min-h-11">
                <Link to="/delivery/m/start">返回客户端首页</Link>
              </Button>
            </section>
          ) : config.isPending ? (
            <PageSkeleton />
          ) : config.isError ? (
            <div className="license-mobile-card space-y-3 p-6 text-center">
              <p role="alert" className="text-sm text-destructive">
                {readLicenseMobileError(config.error, '无法读取授权接入配置，请稍后重试')}
              </p>
              <Button type="button" variant="outline" size="sm" onClick={() => void config.refetch()}>
                重新加载
              </Button>
            </div>
          ) : (
            <>
              {screen.kind === 'list' && (
                <>
                  {!config.data?.readConfigured && (
                    <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                      {config.data?.message || '尚未接入授权系统，暂不能加载申请记录。'}
                    </div>
                  )}
                  <LicenseMobileList
                    enabled={config.data?.readConfigured === true}
                    refreshToken={refreshToken}
                    onOpenDetail={row => setScreen({ kind: 'detail', row })}
                    onCreate={() => setScreen({ kind: 'create' })}
                    onRefresh={() => setRefreshToken(value => value + 1)}
                  />
                </>
              )}
              {screen.kind === 'create' && (
                <div className="license-mobile-card p-4">
                  <LicenseCreateForm
                    key="mobile-create"
                    mobile
                    onSaved={() => {
                      setScreen({ kind: 'list' });
                      setRefreshToken(value => value + 1);
                    }}
                  />
                </div>
              )}
              {screen.kind === 'edit' && (
                <div className="license-mobile-card p-4">
                  <LicenseCreateForm
                    key={`mobile-edit-${String(screen.detail.id ?? '')}`}
                    mobile
                    initialValues={licenseMobileEditValues(screen.detail)}
                    onSaved={() => {
                      setScreen({ kind: 'list' });
                      setRefreshToken(value => value + 1);
                    }}
                  />
                </div>
              )}
            </>
          )}
        </>
      )}
    </main>
  );
}
