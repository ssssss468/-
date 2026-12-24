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
  {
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
  },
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
      columns={deliveryColumns(setEditId, setLicenseTicket, showLicenseApply)}
      dataSource={items}
      rowKey="id"
      loading={loading}
      size="middle"
      scroll={{ x: 1400, y: 500 }}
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
