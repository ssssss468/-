import LicenseCreateForm from './LicenseCreateForm';
import { TicketAttachment } from '../ticket-detail/TicketAttachment';
import { licenseAttachmentsError, type LicenseAttachment } from '@shared/delivery-source/license-attachments';
import { useState, useEffect } from 'react';
import { Table, Modal, Form, Input, Select, Button, Alert, Descriptions, Steps, DatePicker } from 'antd';
import type { TableColumnsType } from 'antd';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  LicenseItem,
  LicenseConfiguration,
  LicenseList,
  LicenseDetailData,
} from '@shared/delivery-source/license.interface';
import {
  LICENSE_APPLY_TYPE_FILTER,
  LICENSE_APPLY_STATUS_OPTIONS,
  LICENSE_STATUS_LABEL,
  LICENSE_FINANCE_OPTIONS,
} from '@shared/delivery-source/license.interface';

/** 9527 license_apply 列表页完整复刻：筛选区、状态枚举、操作列条件按钮、双审批引擎进度、业务/财务审核 */
export default function LicensePage() {
  const [rows, setRows] = useState<LicenseItem[]>([]),
    [total, setTotal] = useState(0),
    [page, setPage] = useState(1),
    [config, setConfig] = useState<LicenseConfiguration | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false),
    [mode, setMode] = useState(''),
    [detail, setDetail] = useState<LicenseDetailData>({}),
    [progress, setProgress] = useState<
      {
        title: string;
        description?: string;
      }[]
    >([]);
  const [form] = Form.useForm(),
    [filters] = Form.useForm();
  /** 9527 审核弹窗状态 */
  const [auditRemark, setAuditRemark] = useState(''),
    [auditSubmitting, setAuditSubmitting] = useState(false),
    [auditLaunchTime, setAuditLaunchTime] = useState<string[]>([]);
  const auditStatus = detail?.audit_status;
  const isFinanceAudit = auditStatus === 2;

  async function load(current = page) {
    if (!config?.readConfigured) return;
    setLoading(true);
    try {
      const fv = filters.getFieldsValue();
      const r = await http.post<{
        data: LicenseList;
      }>('/api/delivery-migrated/software-licenses/list', {
        page: current,
        page_size: 50,
        ...fv,
        create_time: fv?.create_time?.map((d: unknown) => String(d)) ?? undefined,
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

  /** 9527 show_process：双引擎——feishu_flow_id 有值走飞书流程，否则走云之家 */
  async function showProcess(row: LicenseItem) {
    setMode('进度');
    setProgress([]);
    try {
      const r = await http.post<{
        data: { list_data: { title: string; description?: string }[]; has_next?: boolean; status?: string };
      }>('/api/delivery-migrated/software-licenses/progress', { apply_id: row.id });
      const list = r.data.data.list_data || [];
      setProgress(list);
    } catch {
      setError('审批进度读取失败');
    }
  }
  /** 9527 showLicenseExamine：audit_status=2 → 财务审核 */
  function showAudit(row: LicenseItem) {
    setMode(Number(row.audit_status) === 2 ? '财务审核' : '审核');
    setDetail({});
    setAuditRemark('');
    setAuditLaunchTime([]);
    void http
      .post<{ data: { license_data: LicenseDetailData } }>('/api/delivery-migrated/software-licenses/detail', {
        id: row.id,
      })
      .then((r) => setDetail(r.data.data.license_data || {}))
      .catch(() => setError('授权详情读取失败'));
  }
  function showView(row: LicenseItem) {
    setMode('查看');
    setDetail({});
    void http
      .post<{ data: { license_data: LicenseDetailData } }>('/api/delivery-migrated/software-licenses/detail', {
        id: row.id,
      })
      .then((r) => setDetail(r.data.data.license_data || {}))
      .catch(() => setError('授权详情读取失败'));
  }
  /** 9527 approved_status → 审核统一在飞书完成；本地端点仅兜底平台功能申请等未接飞书类型 */
  async function auditOperation(isAgree: boolean) {
    if (auditSubmitting) return;
    setAuditSubmitting(true);
    try {
      const par: Record<string, unknown> = { id: detail.id, is_agree: isAgree, remark: auditRemark };
      if (isFinanceAudit) par.launch_time = auditLaunchTime;
      await http.post('/api/delivery-migrated/software-licenses/audit', par);
      Modal.success({ content: isAgree ? '审核通过' : '已退回' });
      setMode('');
      void load();
    } catch {
      setError('审核提交失败');
    } finally {
      setAuditSubmitting(false);
    }
  }
  /** 撤回：仅审批中（apply_status_code=1）且由申请人本人操作 */
  async function cancelApply(row: LicenseItem) {
    try {
      await http.post('/api/delivery-migrated/software-licenses/cancel', { id: row.id });
      Modal.success({ content: '已撤回飞书审批' });
      void load();
    } catch {
      setError('撤回失败：' + '仅申请人可在审批中撤回');
    }
  }
  /** 重新发起：仅未发起/拒绝/撤回状态 */
  async function relaunchApply(row: LicenseItem) {
    try {
      await http.post('/api/delivery-migrated/software-licenses/relaunch', { id: row.id });
      Modal.success({ content: '飞书审批已重新发起' });
      void load();
    } catch {
      setError('重新发起失败，请稍后重试');
    }
  }

  const columns: TableColumnsType<LicenseItem> = [
    { title: '子系统名称', dataIndex: 'project_name', fixed: 'left', width: 220 },
    { title: '编号', dataIndex: 'license_code', width: 170 },
    { title: '申请类型', dataIndex: 'apply_type', width: 160 },
    { title: '申请人', dataIndex: 'apply_user', width: 130 },
    { title: '申请时间', dataIndex: 'apply_time', width: 190 },
    { title: '备注', dataIndex: 'remark', width: 230, ellipsis: true },
    {
      title: '申请状态',
      dataIndex: 'apply_status',
      width: 130,
      render: (_, r) => {
        const code = r.apply_status_code;
        return code !== undefined && LICENSE_STATUS_LABEL[code] ? LICENSE_STATUS_LABEL[code] : r.apply_status;
      },
    },
    {
      title: '操作',
      fixed: 'right',
      width: 260,
      render: (_, r) => {
        const canHandle = r.handel_license_status !== false;
        const stCode = r.apply_status_code;
        const audit = Number(r.audit_status);
        const showAuditBtn =
          canHandle && stCode !== 3 && ((audit === 0 && stCode !== 6) || (audit === 6 && r.apply_type_code === 2));
        const showCancelBtn = stCode === 1;
        const showRelaunchBtn = stCode === 0 || stCode === 5 || stCode === 6;
        return (
          <>
            {showAuditBtn && (
              <Button type="link" onClick={() => showAudit(r)}>
                审核
              </Button>
            )}
            {showCancelBtn && (
              <Button type="link" onClick={() => cancelApply(r)}>
                撤回
              </Button>
            )}
            {showRelaunchBtn && (
              <Button type="link" onClick={() => relaunchApply(r)}>
                重新发起
              </Button>
            )}
            <Button type="link" onClick={() => showView(r)}>
              查看
            </Button>
            <Button type="link" onClick={() => showProcess(r)}>
              进度
            </Button>
          </>
        );
      },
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
      {error && <Alert type="error" message={error} closable onClose={() => setError('')} />}
      <Form
        form={filters}
        layout="inline"
        onFinish={() => {
          setPage(1);
          void load(1);
        }}
      >
        <Form.Item name="park_code" label="车场编码">
          <Input placeholder="请输入车场编码" />
        </Form.Item>
        <Form.Item name="pro_name" label="子系统名称">
          <Input placeholder="请输入子系统名称" />
        </Form.Item>
        <Form.Item name="license_code" label="编号">
          <Input placeholder="请输入编号" />
        </Form.Item>
        <Form.Item name="apply_type" label="申请类型">
          <Select allowClear placeholder="全部" style={{ width: 160 }} options={LICENSE_APPLY_TYPE_FILTER} />
        </Form.Item>
        <Form.Item name="apply_status" label="申请状态">
          <Select allowClear placeholder="全部" style={{ width: 160 }} options={LICENSE_APPLY_STATUS_OPTIONS} />
        </Form.Item>
        <Form.Item name="create_time" label="申请时间">
          <DatePicker.RangePicker />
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
        scroll={{ x: 1500 }}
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
        footer={
          mode === '创建' ? null : mode === '查看' || mode === '进度' ? (
            <Button onClick={() => setMode('')}>关闭</Button>
          ) : (
            <>
              <Button onClick={() => setMode('')}>取消</Button>
              <Button type="primary" loading={auditSubmitting} disabled={!config?.readConfigured} onClick={() => auditOperation(true)}>
                同意
              </Button>
              <Button danger loading={auditSubmitting} disabled={!config?.readConfigured} onClick={() => auditOperation(false)}>
                不同意
              </Button>
            </>
          )
        }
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
            {Array.isArray(detail.file_list) && !licenseAttachmentsError(detail.file_list) && <section className="mt-3 space-y-2">
              <h3 className="text-sm font-medium">申请文件</h3>
              {(detail.file_list as LicenseAttachment[]).map(file => <TicketAttachment key={file.filePath} name={file.name} url={file.url} />)}
            </section>}
            {/* 9527：授权激活码（有值才显示，只读） */}
            {detail.activation_code && (
              <Descriptions
                className="mt-3"
                bordered
                column={1}
                items={[{ key: 'ac', label: '授权激活码', children: String(detail.activation_code) }]}
              />
            )}
            {/* 9527：流转意见逐条展示 */}
            {Array.isArray(detail.examine_opinion_list) && detail.examine_opinion_list.length > 0 && (
              <Descriptions
                className="mt-3"
                bordered
                column={1}
                items={detail.examine_opinion_list!.map((op, i) => ({
                  key: String(i),
                  label: `流转意见 ${i + 1}`,
                  children: String(op),
                }))}
              />
            )}
            {/* 9527：财务审核 = finance_list 下拉 + launch_time 日期可编辑；业务审核 = 自由文本 */}
            <div className="mt-5 space-y-3">
              {isFinanceAudit ? (
                <>
                  <Select
                    placeholder="请选择财务意见"
                    style={{ width: 320 }}
                    options={LICENSE_FINANCE_OPTIONS.map((o) => ({ label: o.name, value: o.name }))}
                    onChange={(v) => setAuditRemark(v)}
                  />
                  {auditRemark === '其他' && (
                    <Input placeholder="请输入意见" onChange={(e) => setAuditRemark(e.target.value)} />
                  )}
                  <div>
                    <span className="mr-2 text-sm">上线时间：</span>
                    <DatePicker.RangePicker
                      value={undefined}
                      onChange={(dates) =>
                        setAuditLaunchTime(dates?.map((d) => d.format('YYYY-MM-DD')) ?? [])
                      }
                    />
                  </div>
                </>
              ) : (
                <Input.TextArea
                  placeholder="审核意见"
                  value={auditRemark}
                  onChange={(e) => setAuditRemark(e.target.value)}
                />
              )}
              <Alert
                type="warning"
                message="飞书审批中的申请请在飞书待办里处理；此处审核仅用于未发起飞书审批的兜底类型"
              />
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
