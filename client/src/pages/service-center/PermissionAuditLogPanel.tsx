import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {
  permissionAuditActionLabel,
  type PermissionAuditLogList,
} from '../../../../shared/admin-access';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api-error';

async function fetchAuditLogs(page: number): Promise<PermissionAuditLogList> {
  const response = await axiosForBackend({
    url: '/api/service-center/permissions/audit-logs',
    params: { page },
    method: 'GET',
  });
  if (response.status >= 400) throw Object.assign(new Error('权限操作日志暂不可用。'), { response });
  return response.data;
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('zh-CN', { hour12: false });
}

export default function PermissionAuditLogPanel() {
  const [page, setPage] = useState(1);
  const logs = useQuery({
    queryKey: ['access-audit-logs', page],
    queryFn: () => fetchAuditLogs(page),
    retry: false,
  });

  return <section className="after-panel permission-form">
    <div className="permission-section-head">
      <h2>操作日志</h2>
      {logs.data && <span className="permission-summary">共 {logs.data.total} 条</span>}
    </div>
    <p className="permission-hint">记录角色创建、角色权限修改，以及使用人角色的分配与移除；按最新操作倒序展示。</p>
    {logs.isPending ? <div className="grid gap-2" aria-label="正在读取操作日志">
      {Array.from({ length: 5 }).map((_, index) => <div key={index} className="flex items-center gap-3 rounded-md border px-3 py-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 flex-1" />
      </div>)}
    </div> : logs.error ? <div>
      <p role="alert">{getApiErrorMessage(logs.error)}</p>
      <Button variant="outline" disabled={logs.isFetching} onClick={() => { void logs.refetch(); }}>重试</Button>
    </div> : logs.data.logs.length ? <div className="after-table-wrap">
      <table className="after-table permission-audit-table">
        <thead><tr><th>操作时间</th><th>操作人</th><th>操作类型</th><th>变更内容</th></tr></thead>
        <tbody>{logs.data.logs.map((log) => <tr key={log.id}>
          <td>{formatTime(log.createdAt)}</td>
          <td>{log.actorName}</td>
          <td><span className="after-status">{permissionAuditActionLabel(log.action)}</span></td>
          <td>
            <div>{log.summary}</div>
            {log.detail.changedPermissions?.length ? <ul className="permission-audit-changes">
              {log.detail.changedPermissions.map((change, index) => <li key={change.label + '-' + index}>
                {change.label}：{change.before} → {change.after}
              </li>)}
            </ul> : null}
          </td>
        </tr>)}</tbody>
      </table>
    </div> : <p className="permission-empty">暂无权限变更操作日志。</p>}
    <div className="after-pagination">
      {page > 1 && <Button variant="outline" onClick={() => setPage(page - 1)}>上一页</Button>}
      {logs.data?.hasMore && <Button variant="outline" onClick={() => setPage(page + 1)}>下一页</Button>}
    </div>
  </section>;
}
