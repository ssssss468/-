import LicenseCreateForm from './LicenseCreateForm';
import { useState, useEffect } from 'react';
import { Table, Modal, Form, Input, Select, Button, Alert, Descriptions, Steps } from 'antd';
import type { TableColumnsType } from 'antd';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { LicenseItem, LicenseConfiguration, LicenseList } from '@shared/delivery-source/license.interface';
export default function LicensePage() {
  const [rows, setRows] = useState<LicenseItem[]>([]),
    [total, setTotal] = useState(0),
    [page, setPage] = useState(1),
    [config, setConfig] = useState<LicenseConfiguration | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false),
    [mode, setMode] = useState(''),
    [detail, setDetail] = useState<Record<string, unknown>>({}),
    [progress, setProgress] = useState<
      {
        title: string;
        description?: string;
      }[]
    >([]);
  const [form] = Form.useForm(),
    [filters] = Form.useForm();
  async function load(current = page) {
    if (!config?.readConfigured) return;
    setLoading(true);
    try {
      const r = await http.post<{
        data: LicenseList;
      }>('/api/delivery-migrated/software-licenses/list', {
        page: current,
        pageSize: 50,
        ...filters.getFieldsValue(),
      });
      if (!Array.isArray(r.data.data?.items)) throw Error();
      setRows(r.data.data.items);
      setTotal(r.data.data.total);
      setError('');
    } catch {
      setError('无法读取授权列表，请核对接口配置及当前用户数据范围');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    http
      .get<LicenseConfiguration>('/api/delivery-migrated/software-licenses/configuration')
      .then((r) => setConfig(r.data))
      .catch(() => setError('无法读取授权接入配置'));
  }, []);
  useEffect(() => {
    void load();
  }, [config]);
  async function show(row: LicenseItem, next: string) {
    setDetail({});
    setProgress([]);
    setMode(next);
    try {
      if (next === '进度') {
        const r = await http.post<{
          data: {
            list_data: {
              title: string;
              description?: string;
            }[];
          };
        }>('/api/delivery-migrated/software-licenses/progress', { apply_id: row.id });
        setProgress(r.data.data.list_data || []);
      } else {
        const r = await http.post<{
          data: {
            license_data: Record<string, unknown>;
          };
        }>('/api/delivery-migrated/software-licenses/detail', { id: row.id });
        setDetail(r.data.data.license_data || {});
      }
    } catch {
      setError('授权详情或进度读取失败');
    }
  }
  const columns: TableColumnsType<LicenseItem> = [
    { title: '子系统名称', dataIndex: 'project_name', fixed: 'left', width: 220 },
    { title: '编号', dataIndex: 'license_code', width: 170 },
    { title: '申请类型', dataIndex: 'apply_type', width: 160 },
    { title: '申请人', dataIndex: 'apply_user', width: 130 },
    { title: '申请时间', dataIndex: 'apply_time', width: 190 },
    { title: '备注', dataIndex: 'remark', width: 230 },
    { title: '申请状态', dataIndex: 'apply_status', width: 130 },
    {
      title: '操作',
      fixed: 'right',
      width: 210,
      render: (_, r) => (
        <>
          <Button type="link" onClick={() => show(r, '查看')}>
            查看
          </Button>
          <Button type="link" onClick={() => show(r, '进度')}>
            进度
          </Button>
          <Button type="link" onClick={() => show(r, '审核')}>
            审核
          </Button>
        </>
      ),
    },
  ];
  return (
    <div className="space-y-5 p-6">
      <div className="flex justify-between">
        <h1 className="text-2xl font-semibold">软件授权申请</h1>
        <Button
          type="primary"
          onClick={() => {
            form.resetFields();
            setMode('创建');
          }}
        >
          创建软件授权申请
        </Button>
      </div>
      <Alert type="info" message={config?.message || '正在读取接入配置'} />
      {error && <Alert type="error" message={error} />}
      <Form
        form={filters}
        layout="inline"
        onFinish={() => {
          setPage(1);
          void load(1);
        }}
      >
        <Form.Item name="pro_name" label="子系统名称">
          <Input placeholder="请输入子系统名称" />
        </Form.Item>
        <Form.Item name="license_code" label="编号">
          <Input placeholder="请输入编号" />
        </Form.Item>
        <Form.Item name="apply_status" label="申请状态">
          <Select allowClear placeholder="全部" style={{ width: 160 }} options={[]} />
        </Form.Item>
        <Button type="primary" htmlType="submit" disabled={!config?.readConfigured}>
          查询
        </Button>
      </Form>
      <Table
        rowKey="id"
        columns={columns}
        dataSource={rows}
        loading={loading}
        scroll={{ x: 1450 }}
        pagination={{
          current: page,
          pageSize: 50,
          total,
          onChange: (n) => {
            setPage(n);
            void load(n);
          },
        }}
        locale={{
          emptyText: config?.readConfigured ? '暂无申请记录' : '待接入授权系统，尚未加载申请记录',
        }}
      />
      <Modal
        open={!!mode}
        title={mode + '软件授权申请'}
        width={960}
        onCancel={() => setMode('')}
        footer={<Button onClick={() => setMode('')}>关闭</Button>}
      >
        {mode === '创建' ? (
          <LicenseCreateForm />
        ) : mode === '进度' ? (
          progress.length ? (
            <Steps direction="vertical" items={progress} />
          ) : (
            <Alert message="尚未读取到实际审批进度" />
          )
        ) : (
          <>
            <Descriptions
              bordered
              column={2}
              items={[
                ['project_name', '子系统名称'],
                ['related_project_name', '关联项目'],
                ['apply_type', '申请类型'],
                ['reg_type', '注册类型'],
                ['seller_user', '销售负责人'],
                ['pro_service_company', '服务单位'],
                ['contract_no', '合同编号'],
                ['park_code', '车场编码'],
                ['mac', 'MAC地址'],
                ['remark', '备注'],
              ].map(([key, label]) => ({ key, label, children: String(detail[key] ?? '—') }))}
            />
            {mode === '审核' && (
              <div className="mt-5 space-y-3">
                <Input.TextArea placeholder="审核意见" />
                <Button disabled type="primary">
                  通过（待接入审核权限及回写）
                </Button>{' '}
                <Button disabled danger>
                  退回
                </Button>
              </div>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
