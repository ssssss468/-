import {useState} from 'react';
import TicketEditDialog from './TicketEditDialog';
import DeliveryLicenseApplyDialog from './DeliveryLicenseApplyDialog';
import { useDeliveryAccess } from '@client/src/delivery/DeliveryNavEntry';
import { LifeBuoy } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Table, type TableColumnsType } from '@lark-apaas/client-toolkit/antd-table';
import { DELIVERY_NODE_LABELS, type TicketItem } from '@shared/delivery-source/api.interface';
import { visibleDeliveryNodeStatuses } from '@shared/delivery-source/node-status';
import { TicketStatusBadge } from '@client/src/delivery/legacy/components/ticket/badges';
import { Badge } from '@client/src/delivery/legacy/components/ui/badge';
import { UserDisplay } from '@client/src/delivery/legacy/components/business-ui/user-display';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@client/src/delivery/legacy/components/ui/empty';
import { formatDateTime } from './format';

interface TicketTableProps {
  items: TicketItem[];
  total: number;
  page: number;
  pageSize: number;
  loading: boolean;
  delivery?: boolean;
  onPageChange: (page: number) => void;
}

const nodeStatusTone = (code?: string): string => {
  if (code === 'completed') return 'bg-emerald-100 text-emerald-700';
  if (code === 'in_progress') return 'bg-blue-100 text-blue-700';
  if (code === 'skipped' || code === 'cancelled') return 'bg-slate-200 text-slate-600';
  if (code?.startsWith('pending')) return 'bg-amber-100 text-amber-800';
  return 'bg-slate-100 text-slate-600';
};

const DELIVERY_STATUS_COLUMNS = [
  { node: 'construction', title: '施工状态' },
  { node: 'debugging', title: '调试状态' },
  { node: 'acceptance', title: '验收状态' },
] as const;

const columns: TableColumnsType<TicketItem> = [
  {
    title: '工单号',
    dataIndex: 'ticketNo',
    width: 160,
    fixed: 'left',
    render: (_value: unknown, record: TicketItem) => (
      <Link to={`/delivery/tickets/${record.id}`} className="font-medium text-primary hover:underline">
        {record.ticketNo}
      </Link>
    ),
  },
  {
    title: '创建时间',
    dataIndex: 'createdAt',
    width: 150,
    render: (_value: unknown, record: TicketItem) => formatDateTime(record.createdAt),
  },
  {
    title: '创建人',
    key: 'createdBy',
    width: 120,
    render: (_value: unknown, record: TicketItem) =>
      record.createdBy ? (
        <span onClick={(event) => event.stopPropagation()}>
          <UserDisplay value={[record.createdBy]} size="small" />
        </span>
      ) : (
        '—'
      ),
  },
];

const deliveryColumns = (
  onEdit: (id: string) => void,
  onLicenseApply: (ticket: TicketItem) => void,
  showLicenseApply: boolean,
  delivery: boolean,
): TableColumnsType<TicketItem> => [
  columns[0],
  {
    title: '项目名称',
    key: 'projectName',
    width: 220,
    render: (_value: unknown, record: TicketItem) =>
      record.projectId ? (
        <Link
          to={`/delivery/projects/${record.projectId}`}
          onClick={(event) => event.stopPropagation()}
          className="text-primary hover:underline"
        >
          {record.projectName ?? '待补齐'}
        </Link>
      ) : (
        '待关联'
      ),
  },
  {
    title: '项目负责人',
    dataIndex: 'projectManagerName',
    width: 130,
    render: (value: string | null) => value || '待补齐',
  },
  {
    title: '销售负责人',
    key: 'salesUserId',
    width: 140,
    render: (_value: unknown, record: TicketItem) =>
      record.salesUserId ? (
        <span onClick={(event) => event.stopPropagation()}>
          <UserDisplay value={[record.salesUserId]} size="small" />
        </span>
      ) : record.salesName ? (
        record.salesName
      ) : (
        '待补齐'
      ),
  },
  {
    title: '销售合同',
    dataIndex: 'contractNo',
    width: 180,
    render: (value: string | null) => value || '待关联',
  },
  ...(delivery
    ? DELIVERY_STATUS_COLUMNS.map(({ node, title }) => ({
        title,
        key: `${node}Status`,
        width: 130,
        render: (_value: unknown, record: TicketItem) => {
          const status = record.nodeStatuses?.find((item) => item.node === node);
          if (!status) return <span className="text-muted-foreground">—</span>;
          return (
            <Badge
              variant="outline"
              className={`whitespace-nowrap border-transparent font-normal ${nodeStatusTone(status.statusCode)}`}
            >
              {status.statusLabel}
            </Badge>
          );
        },
      }))
    : [{
        title: '当前节点和状态',
        key: 'nodeStatus',
        width: 180,
        render: (_value: unknown, record: TicketItem) => {
          const nodeStatuses = visibleDeliveryNodeStatuses(record.nodeStatuses ?? []);
          return nodeStatuses.length ? (
            <div className="space-y-0.5">
              {nodeStatuses.map((item) => (
                <div key={item.node} className="whitespace-nowrap">
                  {item.label}-{item.statusLabel}
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-0.5">
              <div>{record.currentNode ? DELIVERY_NODE_LABELS[record.currentNode] : '—'}</div>
              <TicketStatusBadge
                status={record.status}
                ticketType={record.ticketType}
                currentNode={record.currentNode}
                displayStatus={record.displayStatus}
              />
            </div>
          );
        },
      }]),
  columns[1],
  columns[2],
  {
    title: '操作',
    key: 'actions',
    width: showLicenseApply ? 300 : 180,
    fixed: 'right',
    align: 'center',
    render: (_value: unknown, record: TicketItem) => (
      <div className="flex justify-center gap-4">
        <Link to={`/delivery/tickets/${record.id}`} onClick={event=>event.stopPropagation()} className="text-primary hover:underline">查看详情</Link>
        <button type="button" aria-label={`编辑工单 ${record.ticketNo}`} onClick={event=>{event.stopPropagation();onEdit(record.id)}} className="text-primary hover:underline">编辑</button>
        {showLicenseApply && (
          <button type="button" aria-label={`为工单 ${record.ticketNo} 创建软件授权申请`} onClick={event=>{event.stopPropagation();onLicenseApply(record)}} className="text-primary hover:underline">软件授权申请</button>
        )}
      </div>
    ),
  },
];

const emptyState = (
  <Empty className="py-10">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <LifeBuoy />
      </EmptyMedia>
      <EmptyTitle>暂无工单</EmptyTitle>
      <EmptyDescription>调整筛选条件或新建工单后再试</EmptyDescription>
    </EmptyHeader>
  </Empty>
);

export const TicketTable = ({
  items,
  total,
  page,
  pageSize,
  loading,
  delivery,
  onPageChange,
}: TicketTableProps) => {
  const navigate = useNavigate();
  const access = useDeliveryAccess();
  const [editId,setEditId]=useState<string|null>(null);
  const [licenseTicket,setLicenseTicket]=useState<TicketItem|null>(null);
  const showLicenseApply = delivery === true && access.data?.canManageLicenses === true;

  return (
    <>
    <Table
      columns={deliveryColumns(setEditId, setLicenseTicket, showLicenseApply, delivery === true)}
      dataSource={items}
      rowKey="id"
      loading={loading}
      size="middle"
      scroll={{ x: 1700, y: 500 }}
      locale={{ emptyText: emptyState }}
      onRow={(record: TicketItem) => ({
        onClick: () => navigate(`/delivery/tickets/${record.id}`),
        className: 'cursor-pointer',
      })}
      pagination={{
        current: page,
        pageSize,
        total,
        showSizeChanger: false,
        showTotal: (count: number) => `共 ${count} 条`,
        onChange: (nextPage: number) => onPageChange(nextPage),
      }}
    />
    {editId&&<TicketEditDialog ticketId={editId} onClose={()=>setEditId(null)}/>}
    {licenseTicket&&<DeliveryLicenseApplyDialog ticketId={licenseTicket.id} customerName={licenseTicket.customerName} onClose={()=>setLicenseTicket(null)}/>}
    </>
  );
};
