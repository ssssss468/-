import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  ChevronDown,
  FolderKanban,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Table,
  type TableColumnsType,
} from '@lark-apaas/client-toolkit/antd-table';

import { Alert, AlertDescription, AlertTitle } from '@client/src/delivery/legacy/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@client/src/delivery/legacy/components/ui/alert-dialog';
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@client/src/delivery/legacy/components/ui/dropdown-menu';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/delivery/legacy/components/ui/select';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import {
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  type Project,
  type ProjectListParams,
  type ProjectStatus,
} from '@shared/delivery-source/api.interface';

import ProjectFormDialog from './ProjectFormDialog';
import ProjectStatusBadge from './ProjectStatusBadge';
import { nextStatusesOf, PROJECT_STATUS_ACTION_LABELS } from './project-status';
import {
  useChangeProjectStatusMutation,
  useDeleteProjectMutation,
  useProjectsQuery,
} from './use-project-data';

const PAGE_SIZE = 20;

const formatAddress = (project: Project): string =>
  [project.province, project.city, project.district, project.address]
    .filter((part) => Boolean(part))
    .join(' ');

const ProjectsPage = () => {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setKeyword(keywordInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [keywordInput]);

  useEffect(() => {
    setPage(1);
  }, [keyword, statusFilter]);

  const params = useMemo<ProjectListParams>(
    () => ({
      page,
      pageSize: PAGE_SIZE,
      status: statusFilter === 'all' ? undefined : statusFilter,
      keyword: keyword || undefined,
    }),
    [page, statusFilter, keyword],
  );

  const projectsQuery = useProjectsQuery(params);
  const navigate = useNavigate();
  const changeStatusMutation = useChangeProjectStatusMutation();
  const deleteMutation = useDeleteProjectMutation();

  const projects = projectsQuery.data?.items ?? [];
  const total = projectsQuery.data?.total ?? 0;

  const handleChangeStatus = async (project: Project, target: ProjectStatus) => {
    try {
      await changeStatusMutation.mutateAsync({ id: project.id, status: target });
      toast.success(`「${project.name}」已更新为${PROJECT_STATUS_LABELS[target]}`);
    } catch (error) {
      toast.error(getErrorMessage(error, '项目状态更新失败'));
    }
  };

  const handleDelete = async () => {
    if (!deletingProject) return;
    try {
      await deleteMutation.mutateAsync(deletingProject.id);
      toast.success('项目已删除');
      setDeletingProject(null);
    } catch (error) {
      toast.error(getErrorMessage(error, '项目删除失败'));
    }
  };

  const columns: TableColumnsType<Project> = [
    {
      title: '项目编号',
      dataIndex: 'projectNo',
      width: 150,
      fixed: 'left',
      render: (value: string) => (
        <span className="font-mono text-xs text-muted-foreground">{value}</span>
      ),
    },
    {
      title: '项目名称',
      dataIndex: 'name',
      width: 200,
      render: (value: string, record: Project) => (
        <Link
          to={`/delivery/projects/${record.id}`}
          className="font-medium text-foreground hover:text-primary"
        >
          {value}
        </Link>
      ),
    },
    {
      title: '地址',
      dataIndex: 'address',
      width: 240,
      render: (_value: string, record: Project) => (
        <span className="block max-w-[240px] truncate" title={formatAddress(record)}>
          {formatAddress(record)}
        </span>
      ),
    },
    {
      title: '管理方客户',
      dataIndex: 'customerName',
      width: 160,
      render: (value: string | null) => value || '—',
    },
    {
      title: '项目状态',
      dataIndex: 'status',
      width: 100,
      render: (value: ProjectStatus) => <ProjectStatusBadge status={value} />,
    },
    {
      title: '项目标签',
      dataIndex: 'projectTags',
      width: 180,
      render: (value: string | null) => (
        <span className="block max-w-[180px] truncate" title={value ?? ''}>
          {value || '—'}
        </span>
      ),
    },
    {
      title: '设备数',
      dataIndex: 'deviceCount',
      width: 90,
      align: 'right',
    },
    {
      title: '关联合同',
      dataIndex: 'contractCount',
      width: 100,
      align: 'right',
      render: (value: number) => `${value ?? 0} 份`,
    },
    {
      title: '工单数',
      dataIndex: 'ticketCount',
      width: 90,
      align: 'right',
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 150,
      render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '操作',
      key: 'actions',
      width: 150,
      fixed: 'right',
      render: (_value: unknown, record: Project) => (
        <div
          className="flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setEditingProject(record);
              setDialogOpen(true);
            }}
          >
            <Pencil className="h-3.5 w-3.5" />
            编辑
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm">
                状态
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              {nextStatusesOf(record.status).map((target: ProjectStatus) => (
                <DropdownMenuItem
                  key={target}
                  onSelect={() => {
                    void handleChangeStatus(record, target);
                  }}
                >
                  {PROJECT_STATUS_ACTION_LABELS[target] ??
                    `流转为${PROJECT_STATUS_LABELS[target]}`}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => setDeletingProject(record)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                删除项目
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">项目管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            车场项目档案与生命周期状态管理
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingProject(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          新建项目
        </Button>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="搜索项目编号、名称或地址"
            placeholder="搜索项目编号、名称或地址"
            className="w-72 pl-8"
            value={keywordInput}
            onChange={(event) => setKeywordInput(event.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-36" aria-label="按项目状态筛选">
            <SelectValue placeholder="全部状态" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部状态</SelectItem>
            {PROJECT_STATUSES.map((status: ProjectStatus) => (
              <SelectItem key={status} value={status}>
                {PROJECT_STATUS_LABELS[status]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card className="mt-6">
        <CardHeader className="p-5 pb-0">
          <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <FolderKanban className="h-4 w-4" />
            共 {total} 个项目
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5">
          {projectsQuery.isError ? (
            <Alert variant="destructive">
              <AlertTitle>项目列表加载失败</AlertTitle>
              <AlertDescription>
                {getErrorMessage(projectsQuery.error, '请稍后重试')}
                <Button
                  variant="outline"
                  size="sm"
                  className="ml-3"
                  onClick={() => void projectsQuery.refetch()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  重试
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <Table<Project>
              rowKey="id"
              columns={columns}
              dataSource={projects}
              loading={projectsQuery.isLoading}
              scroll={{ x: 1460, y: 520 }}
              onRow={(record: Project) => ({
                onClick: () => navigate(`/delivery/projects/${record.id}`),
                className: 'cursor-pointer',
              })}
              locale={{
                emptyText: (
                  <div className="py-10 text-sm text-muted-foreground">
                    暂无项目，点击右上角「新建项目」开始建档
                  </div>
                ),
              }}
              pagination={{
                current: page,
                pageSize: PAGE_SIZE,
                total,
                showSizeChanger: false,
                onChange: (nextPage: number) => setPage(nextPage),
              }}
            />
          )}
        </CardContent>
      </Card>

      <ProjectFormDialog
        open={dialogOpen}
        onOpenChange={(nextOpen) => {
          setDialogOpen(nextOpen);
          if (!nextOpen) setEditingProject(null);
        }}
        project={editingProject}
      />

      <AlertDialog
        open={Boolean(deletingProject)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setDeletingProject(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除项目</AlertDialogTitle>
            <AlertDialogDescription>
              确认删除项目「{deletingProject?.name ?? ''}」？删除后关联的合同、设备与工单档案将失去项目归属。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void handleDelete()}
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ProjectsPage;
