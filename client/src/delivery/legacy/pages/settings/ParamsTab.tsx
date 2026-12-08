import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';

import { listSysParams } from '@client/src/delivery/legacy/api/settings';
import { Alert, AlertDescription, AlertTitle } from '@client/src/delivery/legacy/components/ui/alert';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Card } from '@client/src/delivery/legacy/components/ui/card';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { formatDateTime } from '@client/src/delivery/legacy/utils/format';
import type { SysParamItem } from '@shared/delivery-source/api.interface';

import AccessDenied from './AccessDenied';
import ParamEditDialog from './ParamEditDialog';
import { getSettingsErrorMessage, isPermissionDenied } from './helpers';

/** 预置业务参数说明（服务端未填写 remark 时兜底展示） */
const PRESET_PARAM_HINTS: Record<string, string> = {
  response_timeout_minutes: '响应超时分钟数，默认 30 分钟',
};

const ROW_GRID = 'grid-cols-[1.3fr_1fr_1.4fr_160px_160px_70px]';

const ParamRowSkeleton = () => (
  <div className={`grid ${ROW_GRID} items-center gap-3 border-t px-5 py-3`}>
    <Skeleton className="h-4 w-28" />
    <Skeleton className="h-4 w-16" />
    <Skeleton className="h-4 w-full" />
    <Skeleton className="h-4 w-24" />
    <Skeleton className="h-4 w-24" />
    <Skeleton className="h-7 w-12" />
  </div>
);

const ParamsTab = () => {
  const [editingParam, setEditingParam] = useState<SysParamItem | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['sys-params'],
    queryFn: listSysParams,
    retry: false,
  });

  const openEditDialog = (param: SysParamItem): void => {
    setEditingParam(param);
    setDialogOpen(true);
  };

  if (isError && isPermissionDenied(error)) {
    return <AccessDenied />;
  }

  const params: SysParamItem[] = data?.items ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          业务参数控制工单流转的判定阈值，修改后立即生效。
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void refetch();
          }}
          disabled={isFetching}
        >
          刷新
        </Button>
      </div>

      {isError ? (
        <div className="space-y-3">
          <Alert variant="destructive">
            <AlertTriangle className="size-4" />
            <AlertTitle>业务参数加载失败</AlertTitle>
            <AlertDescription>
              {getSettingsErrorMessage(error, '暂时无法获取业务参数，请稍后重试')}
            </AlertDescription>
          </Alert>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void refetch();
            }}
          >
            重试
          </Button>
        </div>
      ) : (
        <Card className="py-0">
          <div className="overflow-x-auto">
            <div className="min-w-[1040px]">
              <div
                className={`grid ${ROW_GRID} gap-3 bg-muted/40 px-5 py-3 text-xs font-medium text-muted-foreground`}
              >
                <span>参数键</span>
                <span>参数值</span>
                <span>说明</span>
                <span>创建时间</span>
                <span>更新时间</span>
                <span>操作</span>
              </div>
              {isLoading ? (
                Array.from({ length: 4 }).map((_, index) => (
                  <ParamRowSkeleton key={index} />
                ))
              ) : params.length === 0 ? (
                <p className="border-t px-5 py-10 text-center text-sm text-muted-foreground">
                  暂无业务参数
                </p>
              ) : (
                params.map((param) => (
                  <div
                    key={param.paramKey}
                    className={`grid ${ROW_GRID} items-center gap-3 border-t px-5 py-3 text-sm`}
                  >
                    <span className="truncate font-mono text-xs">{param.paramKey}</span>
                    <span className="truncate font-medium">{param.paramValue}</span>
                    <span className="truncate text-muted-foreground">
                      {param.remark ||
                        PRESET_PARAM_HINTS[param.paramKey] ||
                        '—'}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(param.createdAt)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(param.updatedAt)}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="justify-self-start"
                      onClick={() => openEditDialog(param)}
                    >
                      编辑
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </Card>
      )}

      <ParamEditDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        param={editingParam}
      />
    </div>
  );
};

export default ParamsTab;
