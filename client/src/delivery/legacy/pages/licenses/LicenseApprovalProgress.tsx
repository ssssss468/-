import { Steps, Tag } from 'antd';
import './LicenseApprovalProgress.css';
import type {
  LicenseApprovalNodeStatus,
  LicenseApprovalProgressComment,
  LicenseApprovalProgressNode,
  LicenseApprovalProgressTask,
  LicenseApprovalTaskStatus,
} from '@shared/delivery-source/license.interface';

interface LicenseApprovalProgressProps {
  approvalName?: string;
  nodes: LicenseApprovalProgressNode[];
}

const NODE_STATUS_LABEL: Record<LicenseApprovalNodeStatus, string> = {
  APPROVED: '已通过',
  PENDING: '审批中',
  REJECTED: '已拒绝',
  WAITING: '待审批',
  CC: '已抄送',
  END: '流程结束',
};

const NODE_STATUS_COLOR: Record<LicenseApprovalNodeStatus, string> = {
  APPROVED: 'green',
  PENDING: 'blue',
  REJECTED: 'red',
  WAITING: 'default',
  CC: 'cyan',
  END: 'default',
};

const TASK_STATUS_LABEL: Record<LicenseApprovalTaskStatus, string> = {
  PENDING: '审批中',
  APPROVED: '已通过',
  REJECTED: '已拒绝',
  TRANSFERRED: '已转交',
  DONE: '已提交',
  WAITING: '待审批',
};

const STEP_STATUS: Record<LicenseApprovalNodeStatus, 'wait' | 'process' | 'finish' | 'error'> = {
  APPROVED: 'finish',
  PENDING: 'process',
  REJECTED: 'error',
  WAITING: 'wait',
  CC: 'finish',
  END: 'wait',
};

function formatDateTime(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

function taskTimeText(task: LicenseApprovalProgressTask): string {
  const start = formatDateTime(task.startTime);
  const end = formatDateTime(task.endTime);
  if (start && end && start !== end) return `到达 ${start} · 审批 ${end}`;
  if (end) return end;
  if (start) return `到达 ${start}`;
  return task.status === 'WAITING' ? '尚未流转到该节点' : '';
}

function nodeComments(node: LicenseApprovalProgressNode) {
  if (!node.comments?.length) return null;
  return (
    <div className="mt-2 space-y-1.5">
      {node.comments.map((comment: LicenseApprovalProgressComment) => (
        <div
          key={comment.id}
          className="rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-xs leading-5"
        >
          <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
            <span className="font-medium text-foreground">{comment.name || '—'}</span>
            <Tag color={comment.kind === 'approval' ? 'purple' : 'blue'}>
              {comment.kind === 'approval' ? '审批意见' : '评论'}
            </Tag>
            {comment.createTime && <span>{formatDateTime(comment.createTime)}</span>}
          </div>
          <div className="mt-1 whitespace-pre-wrap break-words text-foreground">{comment.content}</div>
          {comment.replies?.length > 0 && (
            <div className="mt-1 space-y-1 border-l-2 border-border pl-2">
              {comment.replies.map((reply) => (
                <div key={reply.id} className="leading-5">
                  <span className="font-medium text-foreground">{reply.name || '—'}</span>
                  {reply.createTime && (
                    <span className="ml-1.5 text-muted-foreground">{formatDateTime(reply.createTime)}</span>
                  )}
                  <div className="whitespace-pre-wrap break-words text-foreground">{reply.content}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function nodeDescription(node: LicenseApprovalProgressNode) {
  if (node.kind === 'submit') {
    const submitter = node.tasks.map((task) => task.name).filter(Boolean).join('、');
    return (
      <div className="space-y-1 text-sm break-words">
        <div>提交人：{submitter || '—'}</div>
        {node.startTime && <div className="text-muted-foreground">提交时间：{formatDateTime(node.startTime)}</div>}
        {nodeComments(node)}
      </div>
    );
  }
  if (node.kind === 'cc') {
    const names = node.ccUsers.map((user) => user.name).filter(Boolean);
    return <div className="text-sm">抄送：{names.length ? names.join('、') : '—'}</div>;
  }
  if (node.kind === 'end') {
    return <div className="text-sm text-muted-foreground">{node.endTime ? formatDateTime(node.endTime) : '等待审批流程完成'}</div>;
  }
  return (
    <div className="space-y-1 text-sm">
      {node.tasks.length ? node.tasks.map((task, index) => (
        <div
          key={`${task.userId}-${index}`}
          className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2 sm:gap-y-1"
        >
          <span className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span>{task.name}</span>
            <Tag color={task.status === 'REJECTED' ? 'red' : task.status === 'PENDING' ? 'blue' : task.status === 'WAITING' ? 'default' : 'green'}>
              {TASK_STATUS_LABEL[task.status]}
            </Tag>
          </span>
          {taskTimeText(task) && (
            <span className="text-xs leading-5 text-muted-foreground break-words sm:text-sm">
              {taskTimeText(task)}
            </span>
          )}
        </div>
      )) : <div className="text-muted-foreground">暂无审批人信息</div>}
      {nodeComments(node)}
    </div>
  );
}

export default function LicenseApprovalProgress({ approvalName, nodes }: LicenseApprovalProgressProps) {
  return (
    <div className="space-y-3">
      {approvalName && <div className="text-sm text-muted-foreground">审批流程：{approvalName}</div>}
      <Steps
        className="license-approval-steps"
        direction="vertical"
        items={nodes.map((node) => ({
          title: (
            <span className="inline-flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span>{node.name || '审批节点'}</span>
              <Tag color={NODE_STATUS_COLOR[node.status]}>{NODE_STATUS_LABEL[node.status]}</Tag>
              {node.kind === 'approval' && node.nodeType === 'OR' && <Tag color="orange">1人通过即可</Tag>}
            </span>
          ),
          description: nodeDescription(node),
          status: STEP_STATUS[node.status],
        }))}
      />
    </div>
  );
}
