import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  message,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { getApiErrorMessage } from '@/lib/api-error';
import { SOFTWARE_SYSTEMS, type SoftwareSystem } from '@shared/delivery-source/subsystem-rules';

type SubsystemRow = {
  id: string;
  name: string;
  projectId: string;
  contractId: string;
  productType: string;
  systemSoftware: string;
  parkcode: string | null;
  authorizationTime: string | null;
  parkingSpaceCount: number | null;
  channelCount: number | null;
  createdAt: string;
};

type OptionItem = { id: string; name?: string; docNo?: string };

type ModalMode = 'create' | 'edit' | 'view' | 'link-project';

type FormState = {
  name: string;
  projectId: string | undefined;
  contractId: string | undefined;
  productType: SoftwareSystem | undefined;
  systemSoftware: string;
  authorizationTime: string;
  parkcode: string;
  parkingSpaceCount: number | null;
  channelCount: number | null;
};

const PAGE_SIZE = 20;

const EMPTY_FORM: FormState = {
  name: '',
  projectId: undefined,
  contractId: undefined,
  productType: undefined,
  systemSoftware: '',
  authorizationTime: '',
  parkcode: '',
  parkingSpaceCount: null,
  channelCount: null,
};

const HINT_TEXT =
  '软件授权接口及跨系统子系统ID映射尚未配置。当前保存子系统不会冒充已发起授权；授权补充字段和申请入口见软件授权模块。';

function rowToForm(row: SubsystemRow): FormState {
  return {
    name: row.name,
    projectId: row.projectId,
    contractId: row.contractId,
    productType: row.productType as SoftwareSystem,
    systemSoftware: row.systemSoftware,
    authorizationTime: row.authorizationTime ?? '',
    parkcode: row.parkcode ?? '',
    parkingSpaceCount: row.parkingSpaceCount,
    channelCount: row.channelCount,
  };
}

export default function SubsystemsPage() {
  const queryClient = useQueryClient();
  const [input, setInput] = useState('');
  const [page, setPage] = useState(1);
  const [modalMode, setModalMode] = useState<ModalMode | null>(null);
  const [editingRow, setEditingRow] = useState<SubsystemRow | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const listQuery = useQuery({
    queryKey: ['subsystem-management-list'],
    queryFn: async (): Promise<SubsystemRow[]> => {
      const response = await axiosForBackend({
        url: '/api/delivery-migrated/subsystem-management',
        method: 'GET',
      });
      return response.data;
    },
  });

  const optionsQuery = useQuery({
    queryKey: ['subsystem-management-options'],
    queryFn: async (): Promise<{ projects: OptionItem[]; contracts: OptionItem[] }> => {
      const response = await axiosForBackend({
        url: '/api/delivery-migrated/subsystem-management/options',
        method: 'GET',
      });
      return response.data;
    },
  });

  const filtered = useMemo(() => {
    const keyword = input.trim();
    const rows = listQuery.data ?? [];
    if (!keyword) return rows;
    return rows.filter((row) => row.name.toLowerCase().includes(keyword.toLowerCase()));
  }, [listQuery.data, input]);

  const paged = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const projectNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of optionsQuery.data?.projects ?? []) {
      map.set(item.id, item.name ?? '');
    }
    return map;
  }, [optionsQuery.data]);

  const openModal = (mode: ModalMode, row?: SubsystemRow) => {
    setModalMode(mode);
    setEditingRow(row ?? null);
    setForm(row ? rowToForm(row) : EMPTY_FORM);
  };

  const closeModal = () => {
    setModalMode(null);
    setEditingRow(null);
    setForm(EMPTY_FORM);
  };

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleProductTypeChange = (value: SoftwareSystem) => {
    setForm((prev) => ({
      ...prev,
      productType: value,
      systemSoftware: '',
    }));
  };

  const platformOptions = useMemo(() => {
    if (!form.productType) return [];
    return SOFTWARE_SYSTEMS[form.productType].map((item: string) => ({
      label: item,
      value: item,
    }));
  }, [form.productType]);

  const formDisabled = modalMode === 'view' || modalMode === 'link-project';
  const onlyProjectEditable = modalMode === 'link-project';

  const handleSave = async () => {
    if (!form.name.trim()) {
      message.error('请填写子系统名称');
      return;
    }
    if (!form.projectId) {
      message.error('请选择关联项目');
      return;
    }
    if (!form.contractId) {
      message.error('请选择销售合同');
      return;
    }
    if (!form.productType) {
      message.error('请选择软件系统');
      return;
    }
    if (!form.systemSoftware) {
      message.error('请选择所属平台');
      return;
    }
    if (form.productType !== '人行门禁系统' && form.parkingSpaceCount == null) {
      message.error('请填写车位数');
      return;
    }
    if (form.productType === '停车收费系统' && form.channelCount == null) {
      message.error('请填写通道数');
      return;
    }
    const payload = {
      name: form.name.trim(),
      projectId: form.projectId,
      contractId: form.contractId,
      productType: form.productType,
      systemSoftware: form.systemSoftware,
      authorizationTime: form.authorizationTime || undefined,
      parkcode: modalMode === 'create' ? '' : form.parkcode,
      parkingSpaceCount:
        form.productType === '人行门禁系统' ? null : form.parkingSpaceCount,
      channelCount: form.productType === '停车收费系统' ? form.channelCount : null,
    };
    setSaving(true);
    try {
      if (modalMode === 'create') {
        await axiosForBackend({
          url: '/api/delivery-migrated/subsystem-management',
          method: 'POST',
          data: payload,
        });
      } else if (editingRow) {
        await axiosForBackend({
          url: `/api/delivery-migrated/subsystem-management/${editingRow.id}`,
          method: 'PUT',
          data: payload,
        });
      }
      message.success('已保存');
      closeModal();
      await queryClient.invalidateQueries({ queryKey: ['subsystem-management-list'] });
    } catch (error) {
      message.error(getApiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const columns: TableColumnsType<SubsystemRow> = [
    {
      title: '子系统名称',
      dataIndex: 'name',
      width: 220,
      fixed: 'left',
      render: (value: string, row) => (
        <Button type="link" style={{ padding: 0 }} onClick={() => openModal('view', row)}>
          {value || '未命名子系统'}
        </Button>
      ),
    },
    {
      title: '关联项目',
      dataIndex: 'projectId',
      width: 200,
      render: (value: string) => projectNameMap.get(value) || '—',
    },
    { title: '软件系统', dataIndex: 'productType', width: 130 },
    { title: '所属平台', dataIndex: 'systemSoftware', width: 160 },
    {
      title: '车场编码',
      dataIndex: 'parkcode',
      width: 140,
      render: (value: string | null) => value || '—',
    },
    {
      title: '车位数',
      dataIndex: 'parkingSpaceCount',
      width: 90,
      render: (value: number | null) => value ?? '—',
    },
    {
      title: '通道数',
      dataIndex: 'channelCount',
      width: 90,
      render: (value: number | null) => value ?? '—',
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 180,
      render: (value: string) => new Date(value).toLocaleString(),
    },
    {
      title: '操作',
      key: 'actions',
      width: 160,
      fixed: 'right',
      render: (_value, row) => (
        <Space size="small">
          <Button type="link" style={{ padding: 0 }} onClick={() => openModal('edit', row)}>
            编辑
          </Button>
          <Button type="link" style={{ padding: 0 }} onClick={() => openModal('link-project', row)}>
            关联项目
          </Button>
        </Space>
      ),
    },
  ];

  const modalTitle = modalMode
    ? { create: '创建子系统', edit: '编辑子系统', view: '查看子系统', 'link-project': '关联项目' }[modalMode]
    : '';

  return (
    <div className="business-page">
      <div className="page-heading">
        <div>
          <h1>子系统管理</h1>
        </div>
        <div className="heading-actions">
          <Button type="primary" onClick={() => openModal('create')}>
            创建子系统
          </Button>
        </div>
      </div>
      <section className="directory-panel" style={{ padding: 20 }}>
        <div
          className="directory-toolbar"
          style={{ display: 'flex', gap: 12, marginBottom: 20 }}
        >
          <Input
            aria-label="搜索子系统名称"
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              setPage(1);
            }}
            placeholder="搜索子系统名称"
            style={{ width: 280 }}
            allowClear
          />
          <Button onClick={() => listQuery.refetch()} loading={listQuery.isFetching}>
            刷新
          </Button>
        </div>
        {listQuery.error ? (
          <Alert
            type="error"
            message={getApiErrorMessage(listQuery.error)}
            action={<Button onClick={() => listQuery.refetch()}>重试</Button>}
          />
        ) : (
          <Table<SubsystemRow>
            rowKey="id"
            loading={listQuery.isFetching}
            columns={columns}
            dataSource={paged}
            scroll={{ x: 1400 }}
            pagination={{
              current: page,
              pageSize: PAGE_SIZE,
              total: filtered.length,
              onChange: setPage,
              showSizeChanger: false,
            }}
          />
        )}
      </section>
      <Modal
        title={modalTitle}
        open={modalMode !== null}
        onCancel={closeModal}
        width={760}
        footer={
          formDisabled
            ? [
                <Button key="close" onClick={closeModal}>
                  关闭
                </Button>,
              ]
            : [
                <Button key="cancel" onClick={closeModal}>
                  取消
                </Button>,
                <Button key="save" type="primary" loading={saving} onClick={handleSave}>
                  保存
                </Button>,
              ]
        }
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '16px 24px',
            marginTop: 16,
          }}
        >
          <div>
            <div style={{ marginBottom: 6, fontWeight: 500 }}>
              子系统名称 <span style={{ color: '#ff4d4f' }}>*</span>
            </div>
            <Input
              value={form.name}
              disabled={formDisabled}
              onChange={(event) => setField('name', event.target.value)}
              placeholder="请输入子系统名称"
            />
          </div>
          <div>
            <div style={{ marginBottom: 6, fontWeight: 500 }}>
              关联项目 <span style={{ color: '#ff4d4f' }}>*</span>
            </div>
            <Select
              showSearch
              style={{ width: '100%' }}
              value={form.projectId}
              disabled={formDisabled && !onlyProjectEditable}
              placeholder="请选择关联项目"
              options={(optionsQuery.data?.projects ?? []).map((item) => ({
                label: item.name ?? item.id,
                value: item.id,
              }))}
              onChange={(value: string) => setField('projectId', value)}
            />
          </div>
          <div>
            <div style={{ marginBottom: 6, fontWeight: 500 }}>
              销售合同 <span style={{ color: '#ff4d4f' }}>*</span>
            </div>
            <Select
              showSearch
              style={{ width: '100%' }}
              value={form.contractId}
              disabled={formDisabled}
              placeholder="请选择销售合同"
              options={(optionsQuery.data?.contracts ?? []).map((item) => ({
                label: item.docNo ?? item.id,
                value: item.id,
              }))}
              onChange={(value: string) => setField('contractId', value)}
            />
          </div>
          <div>
            <div style={{ marginBottom: 6, fontWeight: 500 }}>
              软件系统 <span style={{ color: '#ff4d4f' }}>*</span>
            </div>
            <Select
              style={{ width: '100%' }}
              value={form.productType}
              disabled={formDisabled}
              placeholder="请选择软件系统"
              options={(Object.keys(SOFTWARE_SYSTEMS) as SoftwareSystem[]).map((item) => ({
                label: item,
                value: item,
              }))}
              onChange={handleProductTypeChange}
            />
          </div>
          <div>
            <div style={{ marginBottom: 6, fontWeight: 500 }}>
              所属平台 <span style={{ color: '#ff4d4f' }}>*</span>
            </div>
            <Select
              style={{ width: '100%' }}
              value={form.systemSoftware || undefined}
              disabled={formDisabled || !form.productType}
              placeholder="请选择所属平台"
              options={platformOptions}
              onChange={(value: string) => setField('systemSoftware', value)}
            />
          </div>
          <div>
            <div style={{ marginBottom: 6, fontWeight: 500 }}>授权时间</div>
            <Input
              value={form.authorizationTime}
              disabled={formDisabled}
              onChange={(event) => setField('authorizationTime', event.target.value)}
              placeholder="非必填"
            />
          </div>
          <div>
            <div style={{ marginBottom: 6, fontWeight: 500 }}>车场编码</div>
            <Input
              value={form.parkcode}
              disabled={formDisabled || modalMode === 'create'}
              onChange={(event) => setField('parkcode', event.target.value)}
              placeholder={
                modalMode === 'create' ? '创建时为空，授权上线后回填' : '请输入车场编码'
              }
            />
          </div>
          {form.productType !== '人行门禁系统' && (
            <div>
              <div style={{ marginBottom: 6, fontWeight: 500 }}>
                车位数 <span style={{ color: '#ff4d4f' }}>*</span>
              </div>
              <InputNumber
                style={{ width: '100%' }}
                min={0}
                precision={0}
                value={form.parkingSpaceCount}
                disabled={formDisabled}
                onChange={(value) => setField('parkingSpaceCount', value)}
                placeholder="请输入车位数"
              />
            </div>
          )}
          {form.productType === '停车收费系统' && (
            <div>
              <div style={{ marginBottom: 6, fontWeight: 500 }}>
                通道数 <span style={{ color: '#ff4d4f' }}>*</span>
              </div>
              <InputNumber
                style={{ width: '100%' }}
                min={0}
                precision={0}
                value={form.channelCount}
                disabled={formDisabled}
                onChange={(value) => setField('channelCount', value)}
                placeholder="请输入通道数"
              />
            </div>
          )}
        </div>
        <div
          style={{
            marginTop: 20,
            padding: '10px 12px',
            background: '#f5f7fa',
            borderRadius: 6,
            fontSize: 13,
            color: '#737a80',
          }}
        >
          {HINT_TEXT}
        </div>
      </Modal>
    </div>
  );
}
