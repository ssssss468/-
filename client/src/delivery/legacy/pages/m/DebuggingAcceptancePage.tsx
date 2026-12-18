import './mobile.css';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';

interface DebuggingCustomerView {
  ticketNo: string;
  receivedAt: string | null;
  ready: boolean;
}

export default function DebuggingAcceptancePage() {
  const { id, token } = useParams();
  const cache = useQueryClient();
  const key = ['debug-customer', id, token];
  const url = '/api/delivery-migrated/debugging/customer/' + id + '/' + token;
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await http.get<DebuggingCustomerView>(url)).data,
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchInterval: current => current.state.data?.receivedAt ? false : 10000,
  });
  const mutation = useMutation({
    mutationFn: () => http.post(url),
    onSuccess: () => cache.invalidateQueries({ queryKey: key }),
  });
  return (
    <main className="delivery-mobile mx-auto max-w-md space-y-5 p-6">
      <h1 className="text-lg font-semibold">调试客户评价</h1>
      {query.isLoading ? <p>正在读取…</p> : query.data ? <>
        <p>工单号：{query.data.ticketNo}</p>
        {query.data.receivedAt ? <>
          <p role="status">调试客户评价已提交</p>
          <p>提交时间：{query.data.receivedAt}</p>
        </> : query.data.ready ? <>
          <p>请确认本次调试服务完成情况后提交客户评价。</p>
          <Button disabled={mutation.isPending} onClick={() => mutation.mutate()}>
            {mutation.isPending ? '正在提交…' : '确认调试服务并提交评价'}
          </Button>
        </> : <p role="status">当前尚不能提交调试客户评价，请等待调试服务商提交回单；若资料已退回，请等待重新提交。</p>}
      </> : <p>{getErrorMessage(query.error, '调试客户评价链接不可用')}</p>}
      {mutation.isError && <p role="alert">{getErrorMessage(mutation.error, '提交失败，请刷新后重试')}</p>}
    </main>
  );
}
