import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  ArrowLeft,
  Building2,
  ChevronDown,
  Cpu,
  FileText,
  LifeBuoy,
  Pencil,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Table,
  type TableColumnsType,
} from '@lark-apaas/client-toolkit/antd-table';

import { Alert, AlertDescription, AlertTitle } from '@client/src/delivery/legacy/components/ui/alert';
import { Badge } from '@client/src/delivery/legacy/components/ui/badge';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@client/src/delivery/legacy/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@client/src/delivery/legacy/components/ui/dropdown-menu';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import {
  CONTRACT_STATUS_LABELS,
  DEVICE_STATUS_LABELS,
  DOC_TYPE_LABELS,
  PROJECT_SOURCE_LABELS,
  PROJECT_STATUS_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_TYPE_LABELS,
  getTicketStatusLabel,
  WARRANTY_START_RULE_LABELS,
  WARRANTY_STATE_LABELS,
  type Contract,
  type Device,
  type Project,
  type ProjectStatus,
  type TicketItem,
  type TicketStatus,
} from '@shared/delivery-source/api.interface';

import ProjectFormDialog from '@client/src/delivery/legacy/pages/projects/ProjectFormDialog';
import ProjectStatusBadge from '@client/src/delivery/legacy/pages/projects/ProjectStatusBadge';
import {
  nextStatusesOf,
  PROJECT_STATUS_ACTION_LABELS,
} from '@client/src/delivery/legacy/pages/projects/project-status';import {
  useChangeProjectStatusMutation,
  useProjectContractsQuery,
  useProjectDevicesQuery,
  useProjectQuery,
  useProjectTicketsQuery,
} from '@client/src/delivery/legacy/pages/projects/use-project-data';

const formatDateTime = (value: string | null): string =>
  value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '—';

const formatDate = (value: string | null): string =>
  value ? dayjs(value).format('YYYY-MM-DD') : '—';

const formatAddress = (project: Project): string =>
  [project.province, project.city, project.district, project.address]
    .filter((part) => Boolean(part))
    .join(' ');

const ticketStatusClass = (status: TicketStatus): string => {
  if (status === 'closed') {
    return 'border-success/20 bg-success/10 text-success';
  }
  if (status === 'cancelled') {
    return 'border-border bg-background text-muted-foreground';
  }
  if (
    status === 'in_progress' ||
    status === 'accepted' ||
    status === 'appointed'
  ) {
    return 'border-info/20 bg-info/10 text-info';
  }
  return 'border-warning/20 bg-warning/10 text-warning';
};

const InfoField = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <div className="space-y-1">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="text-sm text-foreground">{children}</dd>
  </div>
);

const DetailSkeleton = () => (
  <div className="mx-auto max-w-5xl space-y-6 p-8">
    <Skeleton className="h-4 w-28" />
    <div className="space-y-2">
      <Skeleton className="h-7 w-1/3" />
      <Skeleton className="h-4 w-1/4" />
    </div>
    <Card>
      <CardContent className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-2">
        {Array.from({ length: 8 }).map((_item, index) => (
          <div key={index} className="space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-4 w-40" />
          </div>
        ))}
      </CardContent>
    </Card>
    {Array.from({ length: 2 }).map((_item, index) => (
      <Card key={index}>
        <CardContent className="space-y-3 p-5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    ))}
  </div>
);

const ProjectDetailPage = () => {
  const { id = '' } = useParams();
  const [dialogOpen, setDialogOpen] = useState(false);

  const projectQuery = useProjectQuery(id);
  const contractsQuery = useProjectContractsQuery(id);
  const devicesQuery = useProjectDevicesQuery(id);
  const ticketsQuery = useProjectTicketsQuery(id);
  const changeStatusMutation = useChangeProjectStatusMutation();

  if (projectQuery.isLoading) {
    return <DetailSkeleton />;
  }

  if (projectQuery.isError || !projectQuery.data) {
    return (
      <div className="mx-auto max-w-5xl p-8">
        <Link
          to="/delivery/projects"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          返回项目列表
        </Link>
        <Alert variant="destructive" className="mt-6">
          <AlertTitle>项目详情加载失败</AlertTitle>
          <AlertDescription>
            {getErrorMessage(projectQuery.error, '项目不存在或已被删除')}
            <Button
              variant="outline"
              size="sm"
              className="ml-3"
              onClick={() => void projectQuery.refetch()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              重试
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const project = projectQuery.data;

  const handleChangeStatus = async (target: ProjectStatus) => {
    try {
      await changeStatusMutation.mutateAsync({ id: project.id, status: target });
      toast.success(`项目状态已更新为${PROJECT_STATUS_LABELS[target]}`);
    } catch (error) {
      toast.error(getErrorMessage(error, '项目状态更新失败'));
    }
  };

  const contractColumns: TableColumnsType<Contract> = [
    { title: '合同编号', dataIndex: 'docNo', width: 150 },
    { title: '合同标题', dataIndex: 'title', width: 220 },
    {
      title: '单据类型',
      dataIndex: 'docType',
      width: 110,
      render: (value: Contract['docType']) => DOC_TYPE_LABELS[value],
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (value: Contract['status']) => CONTRACT_STATUS_LABELS[value],
    },
    {
      title: '金额（元）',
      dataIndex: 'amount',
      width: 120,
      align: 'right',
      render: (value: string | null) => value ?? '—',
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 150,
      render: (value: string) => formatDateTime(value),
    },
  ];

  const deviceColumns: TableColumnsType<Device> = [
    { title: '设备 SN', dataIndex: 'sn', width: 170 },
    { title: '设备名称', dataIndex: 'name', width: 180 },
    {
      title: '型号',
      dataIndex: 'model',
      width: 140,
      render: (value: string | null) => value || '—',
    },
    {
      title: '设备状态',
      dataIndex: 'status',
      width: 100,
      render: (value: Device['status']) => DEVICE_STATUS_LABELS[value],
    },
    {
      title: '质保状态',
      dataIndex: 'warrantyState',
      width: 100,
      render: (value: Device['warrantyState']) =>
        value ? WARRANTY_STATE_LABELS[value] : '—',
    },
    {
      title: '安装日期',
      dataIndex: 'installedAt',
      width: 120,
      render: (value: string | null) => formatDate(value),
    },
    { title: '创建时间', dataIndex: 'createdAt', width: 165, render: (value: string) => formatDateTime(value) },
  ];

  const ticketColumns: TableColumnsType<TicketItem> = [
    {
      title: '工单号',
      dataIndex: 'ticketNo',
      width: 150,
      render: (value: string, record: TicketItem) => (
        <Link
          to={`/delivery/tickets/${record.id}`}
          className="font-mono text-xs text-primary hover:underline"
        >
          {value}
        </Link>
      ),
    },
    { title: '标题', dataIndex: 'title', width: 220 },
    {
      title: '工单类型',
      dataIndex: 'ticketType',
      width: 110,
      render: (value: TicketItem['ticketType']) => TICKET_TYPE_LABELS[value],
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (value: TicketStatus, record: TicketItem) => (
        <Badge variant="outline" className={ticketStatusClass(value)}>
          {record.displayStatus?.label ?? getTicketStatusLabel(value, record.ticketType, record.currentNode)}
        </Badge>
      ),
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      width: 100,
      render: (value: TicketItem['priority']) => TICKET_PRIORITY_LABELS[value],
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 150,
      render: (value: string) => formatDateTime(value),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-8">
      <Link
        to="/delivery/projects"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        返回项目列表
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">
              {project.name}
            </h1>
            <ProjectStatusBadge status={project.status} />
          </div>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            {project.projectNo}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setDialogOpen(true)}>
            <Pencil className="h-4 w-4" />
            编辑项目
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                状态流转
                <ChevronDown className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              {nextStatusesOf(project.status).map((target: ProjectStatus) => (
                <DropdownMenuItem
                  key={target}
                  onSelect={() => {
                    void handleChangeStatus(target);
                  }}
                >
                  {PROJECT_STATUS_ACTION_LABELS[target] ??
                    `流转为${PROJECT_STATUS_LABELS[target]}`}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <Card>
        <CardHeader className="p-5 pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <Building2 className="h-4 w-4 text-muted-foreground" />
            基本信息
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 pt-0">
          <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <InfoField label="管理方客户">
              {project.customerName ?? '—'}
            </InfoField>
            <InfoField label="所属服务网格">
              {project.gridName ?? '—'}
              {project.gridStaffName ? (
                <span className="text-muted-foreground">
                  {` · 网格员 ${project.gridStaffName}`}
                </span>
              ) : null}
            </InfoField>
            <InfoField label="管理方联系人">
              {project.managerContactName ?? '—'}
            </InfoField>
            <InfoField label="现场联系人">
              {project.siteContactName ?? '—'}
            </InfoField>
            <InfoField label="质保起算规则">
              {project.warrantyStartRule
                ? WARRANTY_START_RULE_LABELS[project.warrantyStartRule]
                : '—'}
            </InfoField>
            <InfoField label="项目来源">
              {project.source ? PROJECT_SOURCE_LABELS[project.source] : '—'}
            </InfoField>
            <InfoField label="是否需要勘察">
              {project.needSiteVisit ? '需要勘察' : '无需勘察'}
            </InfoField>
            <InfoField label="创建时间">
              {formatDateTime(project.createdAt)}
            </InfoField>
            <div className="sm:col-span-2">
              <InfoField label="项目地址">{formatAddress(project)}</InfoField>
            </div>
            <div className="sm:col-span-2">
              <InfoField label="备注">
                <span className="break-words">{project.remark || '—'}</span>
              </InfoField>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-5 pb-3">
          <CardTitle className="flex items-center justify-between gap-2 text-sm font-medium">
            <span className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-muted-foreground" />
              关联合同
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              {project.contractCount} 份
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 pt-0">
          <Table<Contract>
            rowKey="id"
            size="small"
            columns={contractColumns}
            dataSource={contractsQuery.data ?? []}
            loading={contractsQuery.isLoading}
            pagination={false}
            scroll={{ x: 900, y: 320 }}
            locale={{
              emptyText: (
                <div className="py-8 text-sm text-muted-foreground">
                  暂无关联合同
                </div>
              ),
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-5 pb-3">
          <CardTitle className="flex items-center justify-between gap-2 text-sm font-medium">
            <span className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-muted-foreground" />
              关联设备
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              {project.deviceCount} 台
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 pt-0">
          <Table<Device>
            rowKey="id"
            size="small"
            columns={deviceColumns}
            dataSource={devicesQuery.data ?? []}
            loading={devicesQuery.isLoading}
            pagination={false}
            scroll={{ x: 860, y: 320 }}
            locale={{
              emptyText: (
                <div className="py-8 text-sm text-muted-foreground">
                  暂无关联设备
                </div>
              ),
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-5 pb-3">
          <CardTitle className="flex items-center justify-between gap-2 text-sm font-medium">
            <span className="flex items-center gap-2">
              <LifeBuoy className="h-4 w-4 text-muted-foreground" />
              关联工单
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              {project.ticketCount} 张
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 pt-0">
          <Table<TicketItem>
            rowKey="id"
            size="small"
            columns={ticketColumns}
            dataSource={ticketsQuery.data ?? []}
            loading={ticketsQuery.isLoading}
            pagination={false}
            scroll={{ x: 940, y: 360 }}
            locale={{
              emptyText: (
                <div className="py-8 text-sm text-muted-foreground">
                  暂无关联工单
                </div>
              ),
            }}
          />
        </CardContent>
      </Card>

      <ProjectFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        project={project}
      />
    </div>
  );
};

export default ProjectDetailPage;
