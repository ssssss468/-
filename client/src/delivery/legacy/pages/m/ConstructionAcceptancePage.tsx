import './mobile.css';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { CustomerAcceptanceView } from '@shared/delivery-source/api.interface';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';

export default function ConstructionAcceptancePage() {
  const { id, token } = useParams(),
    url = `/api/delivery-migrated/construction-customer/${id}/${token}`;
  const query = useQuery({
    queryKey: ['construction-customer', id, token],
    queryFn: async () =>
      (await axiosForBackend<CustomerAcceptanceView>({ url, method: 'GET' })).data,
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: async () =>
      (await axiosForBackend<CustomerAcceptanceView>({ url, method: 'POST', data: {} })).data,
    retry: false,
    onSuccess: () => void query.refetch(),
  });
  return (
    <main className="delivery-mobile mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-lg font-semibold">客户施工验收确认</h1>
      {query.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : query.data ? (
        <>
          <p>工单号：{query.data.ticketNo}</p>
          <p>项目名称：{query.data.projectName ?? '—'}</p>
          {query.data.receivedAt ? (
            <div><p>已确认施工验收</p><p>确认时间：{new Date(query.data.receivedAt).toLocaleString()}</p></div>
          ) : (
            <Button disabled={mutation.isPending||query.data.ready===false} onClick={() => mutation.mutate()}>
              {query.data.ready===false?'待施工资料提交后确认':'确认验收'}
            </Button>
          )}
        </>
      ) : (
        <p className="text-sm text-destructive">{getErrorMessage(query.error, '验收链接无效')}</p>
      )}
      {mutation.isError ? (
        <p className="text-sm text-destructive">
          {getErrorMessage(mutation.error, '提交失败，请重试')}
        </p>
      ) : null}
    </main>
  );
}
