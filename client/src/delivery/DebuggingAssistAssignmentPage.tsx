import { useState, type ComponentProps } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@client/src/components/ui/button';
import { SearchableOptionSelect } from '@client/src/delivery/SearchableOptionSelect';
import WorkInfoDetails from './legacy/pages/m/components/WorkInfoDetails';
import { getErrorMessage } from './legacy/utils/api-error';

interface AssignmentDocument {
  revision: number;
  state: 'pending' | 'completed' | 'expired';
  expiredReason?: string;
  assigneeName: string | null;
  assistDebugStaffName: string | null;
  options: { id: string; name: string; phone?: string }[];
  work: ComponentProps<typeof WorkInfoDetails>['work'];
}

export default function DebuggingAssistAssignmentPage() {
  const { id, requestId } = useParams();
  const [staffId, setStaffId] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const base = '/api/delivery-migrated/debugging/tickets/' + id;
  const query = useQuery({
    queryKey: ['assist-dispatch', id, requestId],
    queryFn: async () => (await http.get<AssignmentDocument>(base + '/assist-dispatch/' + requestId)).data,
    enabled: !!id && !!requestId,
    retry: false,
  });
  const submit = useMutation({
    mutationFn: async () => {
      await http.post(base + '/assist-debug', { revision: query.data!.revision, staffId, requestId });
    },
    onSuccess: async () => { setSubmitted(true); setStaffId(''); await query.refetch(); },
    onError: async () => { await query.refetch(); },
  });
  const doc = query.data;
  return <main className="mx-auto min-w-0 max-w-2xl space-y-4 p-4 [overflow-wrap:anywhere]">
    <h1 className="text-xl font-semibold">协助调试服务商派单</h1>
    <p className="text-sm text-muted-foreground">填写协助调试服务商并回填工单后，系统向所选人员发送查看执行工单的个人通知。</p>
    {query.isLoading && <p role="status">正在读取派单…</p>}
    {query.error && <p role="alert">{getErrorMessage(query.error, '无法读取协助调试派单')}</p>}
    {doc && !query.error && <>
      <section className="space-y-3 rounded-xl border bg-background p-4">
        <p>工单号　{doc.work.ticketNo}</p>
        <p>当前协助调试服务商　{doc.assistDebugStaffName || '未指定'}</p>
        {doc.state === 'expired' && <p role="status">{doc.expiredReason || '此派单已失效，请从最新群卡进入办理。'}</p>}
        {(submitted || doc.state === 'completed') && <p role="status">已回填协助调试服务商 {doc.assigneeName || doc.assistDebugStaffName}，个人通知已提交处理，请在飞书核对实际收卡。</p>}
        {!submitted && doc.state === 'pending' && <form className="space-y-3" onSubmit={event => {
          event.preventDefault();
          if (staffId && !submit.isPending && !query.isFetching) submit.mutate();
        }}>
          <label className="block min-w-0 space-y-2 text-sm [&_button]:min-h-11 sm:[&_button]:min-h-9">
            <span>协助调试服务商</span>
            <SearchableOptionSelect ariaLabel="协助调试服务商" placeholder="请选择"
              value={staffId} onChange={value => { setStaffId(value); submit.reset(); }}
              options={doc.options} disabled={submit.isPending} />
          </label>
          <Button className="h-auto min-h-11 w-full whitespace-normal sm:min-h-9 sm:w-auto" type="submit" disabled={!staffId || submit.isPending || query.isFetching}>{submit.isPending ? '正在回填…' : '确认回填并通知协助人员'}</Button>
        </form>}
        {submit.error && <p role="alert">{getErrorMessage(submit.error, '回填失败，请重试')}</p>}
      </section>
      <WorkInfoDetails work={doc.work} />
    </>}
  </main>;
}
