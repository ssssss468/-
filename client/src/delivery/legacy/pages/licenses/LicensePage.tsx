import LicenseCreateForm from './LicenseCreateForm';
import LicenseAuthorizationForm from './LicenseAuthorizationForm';
import type { LicenseAuthorizationResult } from '@shared/delivery-source/license-authorization';
import { getErrorMessage } from '../../utils/api-error';
import { TicketAttachment } from '../ticket-detail/TicketAttachment';
import { licenseAttachmentsError, type LicenseAttachment } from '@shared/delivery-source/license-attachments';
import { useState, useEffect, useRef } from 'react';
import type { Dayjs } from 'dayjs';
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
  LICENSE_SOFTWARE_TYPE_FALLBACK,
} from '@shared/delivery-source/license.interface';
import { LICENSE_PARK_CODE_STATUS_LABELS, type LicenseParkCodeBackfillState, type LicenseParkCodeTargetResult } from '@shared/delivery-source/license-parkcode-backfill';
import type { LicenseApprovalDefinition, LicenseApprovalField } from '@shared/delivery-source/license-approval-fields';

function hasSavedValue(value: unknown): boolean {
  return value !== undefined && value !== null && value !== '' &&
    (!Array.isArray(value) || value.length > 0);
}

function savedText(value: unknown): string {
  if (!hasSavedValue(value)) return '—';
  if (Array.isArray(value)) return value.map(savedText).join('、');
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    const label = record.name ?? record.label ?? record.zh_cn ?? record.en_us ?? record.text;
    return label !== undefined ? savedText(label) : JSON.stringify(value);
  }
  return String(value);
}

function savedDate(value: unknown): string {
  if (typeof value !== 'string' || /^\d{4}-\d{2}-\d{2}$/.test(value)) return savedText(value);
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return savedText(value);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  return ['year', 'month', 'day'].map(name => parts.find(part => part.type === name)?.value).join('-');
}

function savedDateTime(value: unknown): string {
  if (typeof value !== 'string') return savedText(value);
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).format(date)
    : savedText(value);
}

function canRetryParkCode(status: string | null | undefined, state: LicenseParkCodeBackfillState | null | undefined) {
  return status === 'APPROVED' && state?.status !== 'completed';
}

const savedColumnLabels: Record<string, string> = {
  erp_number: 'ERP单号', order_no: 'ERP单号', material_name: '物料名称', material_code: '物料编码',
  channel_name: '通道名称', channel_mac: 'MAC地址', use_count: '使用数量', quantity: '使用数量',
  id: '通道ID', name: '通道名称', code: '通道编码', entranceName: '通道名称', customCode: '通道编码',
  pro_name: '子系统名称', related_project_name: '项目名称', park_code: '车场编码',
  subsystem_id: '子系统ID', software_type: '软件类型', file_list: '附件资料',
};

function SavedDetailRows({ label, value }: { label: string; value: unknown }) {
  if (!hasSavedValue(value)) return null;
  const records = Array.isArray(value) && value.every(item => item && typeof item === 'object' && !Array.isArray(item))
    ? value as Record<string, unknown>[] : null;
  const keys = records ? [...new Set(records.flatMap(record => Object.keys(record)))].filter(key => key !== 'subsystem_ref') : [];
  return <section className="mt-4 space-y-2">
    <h3 className="text-sm font-medium">{label}</h3>
    {records && keys.length ? <Table size="small" pagination={false} scroll={{ x: 'max-content' }}
      dataSource={records.map((record, index) => ({ ...record, savedRowKey: String(index) }))} rowKey="savedRowKey"
      columns={keys.map(key => ({
        key, title: savedColumnLabels[key] ?? key, dataIndex: key,
        render: (cell: unknown) => key === 'software_type'
          ? LICENSE_SOFTWARE_TYPE_FALLBACK.find(option => String(option.id) === String(cell))?.name ?? savedText(cell)
          : savedText(cell),
      }))} /> : <p className="whitespace-pre-wrap break-words text-sm">{savedText(value)}</p>}
  </section>;
}

function SavedApprovalField({ field, value, path, labels }: {
  field: LicenseApprovalField; value: unknown; path: string; labels: Record<string, unknown>;
}) {
  if (!hasSavedValue(value)) return null;
  const label = field.name === 'DateInterval' ? '开通时间' : field.name;
  if (field.type === 'fieldList' && Array.isArray(value)) return <section className="mt-4 space-y-2">
    <h3 className="text-sm font-medium">{label}</h3>
    {value.map((row, index) => <div key={index} className="rounded border p-3">
      <p className="text-sm">第 {index + 1} 项</p>
      {(field.children ?? []).map(child => <SavedApprovalField key={child.id} field={child}
        value={row?.[child.id]} path={`${path}.${index}.${child.id}`} labels={labels} />)}
    </div>)}
  </section>;
  const format = () => {
    if (field.type === 'date') return savedDate(value);
    if (field.type === 'dateInterval' && value && typeof value === 'object') {
      const range = value as Record<string, unknown>;
      return `${savedDate(range.start)} 至 ${savedDate(range.end)}`;
    }
    if (field.type === 'radioV2' || field.type === 'checkboxV2') {
      return (Array.isArray(value) ? value : [value]).map(item =>
        field.options.find(option => String(option.value) === String(item))?.text ?? savedText(item)).join('、');
    }
    if (field.type === 'contact' || field.type === 'department') {
      const saved = Array.isArray(labels[path]) ? labels[path] as Array<{ value: string; label: string }> : [];
      return (Array.isArray(value) ? value : [value]).map(item => {
        const name = saved.find(option => String(option.value) === String(item))?.label;
        return name ? `${name}（${String(item)}）` : String(item);
      }).join('、');
    }
    return savedText(value);
  };
  return <Descriptions size="small" column={1} items={[{ key: path, label, children: format() }]} />;
}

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
  const [detailDefinition, setDetailDefinition] = useState<LicenseApprovalDefinition | null>(null);
  const [detailDefinitionError, setDetailDefinitionError] = useState('');
  const [retryingParkCodeId, setRetryingParkCodeId] = useState<string | null>(null);
  const detailRequest = useRef(0);
  const listRequest = useRef(0);
  const currentPage = useRef(page);
  useEffect(() => () => { listRequest.current += 1; }, []);
  useEffect(() => {
    let cancelled = false;
    setDetailDefinition(null);
    setDetailDefinitionError('');
    if (mode !== '查看' || !detail.id) return;
    http.get<LicenseApprovalDefinition>('/api/delivery-migrated/software-licenses/approval-fields', {
      params: { apply_type: detail.apply_type_code ?? detail.apply_type },
    }).then(response => { if (!cancelled) setDetailDefinition(response.data); })
      .catch(() => { if (!cancelled) setDetailDefinitionError('审批字段名称读取失败，以下保留原申请资料供核对'); });
    return () => { cancelled = true; };
  }, [mode, detail.id, detail.apply_type_code, detail.apply_type]);

  async function load(current = currentPage.current) {
    if (!config?.readConfigured) return;
    const request = ++listRequest.current;
    setLoading(true);
    try {
      const fv = filters.getFieldsValue();
      const r = await http.post<{
        data: LicenseList;
      }>('/api/delivery-migrated/software-licenses/list', {
        page: current,
        page_size: 50,
        ...fv,
        create_time: fv?.create_time?.map((date: Dayjs) => date.format('YYYY-MM-DD')) ?? undefined,
      });
      if (request !== listRequest.current) return;
      if (!Array.isArray(r.data.data?.items)) throw Error();
      setRows(r.data.data.items);
      setTotal(r.data.data.total);
      setError('');
    } catch {
      if (request === listRequest.current)
        setError('无法读取授权列表，请核对接口配置及当前用户数据范围');
    } finally {
      if (request === listRequest.current) setLoading(false);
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
  async function readDetail(id: string) {
    const request = ++detailRequest.current;
    setDetail({});
    try {
      const response = await http.post<{ data: { license_data: LicenseDetailData } }>(
        '/api/delivery-migrated/software-licenses/detail', { id },
      );
      if (request === detailRequest.current) setDetail(response.data.data.license_data || {});
    } catch {
      if (request === detailRequest.current) setError('授权详情读取失败');
    }
  }
  function showView(row: LicenseItem, viewMode = '查看') {
    setMode(viewMode);
    void readDetail(row.id);
  }
  function closeDetail() {
    detailRequest.current++;
    setMode('');
  }
  async function retryParkCode(id: string) {
    if (retryingParkCodeId) return;
    setRetryingParkCodeId(id);
    try {
      await http.post('/api/delivery-migrated/software-licenses/retry-parkcode', { id });
      await load();
      if (detail.id === id && mode === '查看') await readDetail(id);
    } catch (failure) {
      setError(getErrorMessage(failure, 'ParkCode回填重试失败'));
    } finally {
      setRetryingParkCodeId(null);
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
    } catch (failure) {
      setError(getErrorMessage(failure, '重新发起失败，请稍后重试'));
    }
  }

  const columns: TableColumnsType<LicenseItem> = [
    { title: '子系统名称', dataIndex: 'project_name', fixed: 'left', width: 220 },
    {
      title: '当前ParkCode',
      dataIndex: 'park_code',
      width: 140,
      render: (_, row) => row.park_code || '未取得',
    },
    {
      title: 'ParkCode回填',
      dataIndex: 'parkcode_backfill',
      width: 150,
      render: (_, row) => {
        const state = row.parkcode_backfill as LicenseParkCodeBackfillState | null | undefined;
        return state ? LICENSE_PARK_CODE_STATUS_LABELS[state.status] ?? state.status
          : row.feishu_status === 'APPROVED' ? '待回填' : '待审批通过';
      },
    },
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
        const showAuthorization = canHandle && stCode === 1 && audit === 3;
        const showCancelBtn = stCode === 1 && audit !== 3;
        const showRelaunchBtn = stCode === 0 || stCode === 5 || stCode === 6;
        return (
          <>
            {showAuthorization && (
              <Button type="link" onClick={() => showView(r, '授权')}>
                办理授权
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
            {[5, 6].includes(stCode) && <Button type="link" onClick={() => showView(r, '修改')}>
              修改后重提
            </Button>}
            {stCode === 1 && <Button type="link" onClick={async () => {
              try {
                await http.post('/api/delivery-migrated/software-licenses/sync', { id: r.id });
                await load();
              } catch (failure) { setError(getErrorMessage(failure, '审批状态刷新失败')); }
            }}>刷新状态</Button>}
            {canRetryParkCode(r.feishu_status, r.parkcode_backfill as LicenseParkCodeBackfillState | null | undefined)
              && <Button type="link" loading={retryingParkCodeId === r.id}
                disabled={retryingParkCodeId !== null} onClick={() => void retryParkCode(r.id)}>重试回填</Button>}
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
          currentPage.current = 1;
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
          <Select allowClear placeholder="全部" style={{ width: 160 }}
            options={LICENSE_APPLY_TYPE_FILTER.map(option => ({ label: option.name, value: option.id }))} />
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
            currentPage.current = n;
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
        onCancel={closeDetail}
        footer={<Button onClick={closeDetail}>关闭</Button>}
      >
        {mode === '授权' ? (
          detail.id
            ? <div className="space-y-4">
              <Descriptions size="small" column={{ xs: 1, sm: 2 }} items={[
                { key: 'name', label: '子系统名称', children: savedText(detail.pro_name) },
                { key: 'parkcode', label: '当前正式车场编码', children: savedText(detail.park_code) },
                {
                  key: 'backfill', label: 'ParkCode回填',
                  children: (detail.parkcode_backfill as LicenseParkCodeBackfillState | null | undefined)?.status
                    ? LICENSE_PARK_CODE_STATUS_LABELS[(detail.parkcode_backfill as LicenseParkCodeBackfillState).status]
                    : '待回填',
                },
              ]} />
              <LicenseAuthorizationForm key={String(detail.id)} detail={detail} onSaved={() => { closeDetail(); void load(); }} />
            </div>
            : <Alert type="info" message="正在读取申请信息" />
        ) : mode === '创建' || mode === '修改' ? (
          mode === '修改' && !detail.id
            ? <Alert type="info" message="正在读取原申请" />
            : <LicenseCreateForm
                initialValues={mode === '修改' ? {
                  ...detail, apply_type: detail.apply_type_code, software_type: detail.software_type_code,
                } : undefined}
                onSaved={() => { setMode(''); void load(); }}
              />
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
              column={{ xs: 1, sm: 2 }}
              items={[
                ['project_name', '子系统名称'],
                ['related_project_name', '关联项目'],
                ['apply_type', '申请类型'],
                ['reg_type', '注册类型'],
                ['seller_user', '销售负责人'],
                ['pro_service_company', '服务单位'],
                ['contract_no', '合同编号'],
                ['mac', 'MAC地址'],
                ['remark', '备注'],
              ].map(([key, label]) => ({
                key, label, children: savedText(detail[key] ?? detail[({
                  project_name: 'pro_name', pro_service_company: 'service_company',
                  contract_no: 'contract_code', mac: 'mac_addr',
                } as Record<string, string>)[key]]),
              }))}
            />
            <Descriptions
              className="mt-3"
              bordered
              column={2}
              items={[
                { key: 'submitted', label: '提交时车场编码', children: savedText(detail.submitted_park_code) },
                { key: 'current', label: '当前正式车场编码', children: savedText(detail.park_code) },
              ]}
            />
            {(() => {
              const state = detail.parkcode_backfill as LicenseParkCodeBackfillState | null | undefined;
              if (!state) return null;
              return <section className="mt-3 space-y-2 rounded border p-3">
                <h3 className="text-sm font-medium">
                  ParkCode自动回填：{LICENSE_PARK_CODE_STATUS_LABELS[state.status] ?? state.status}
                </h3>
                <p className="text-sm text-muted-foreground">{state.message}</p>
                <Descriptions size="small" column={{ xs: 1, sm: 2 }} items={[
                  { key: 'instance', label: '来源审批实例', children: <span className="break-all">{state.instanceCode}</span> },
                  { key: 'attempt', label: '最近处理时间', children: savedDateTime(state.lastAttemptAt) },
                  { key: 'completed', label: '回填完成时间', children: savedDateTime(state.completedAt) },
                ]} />
                <Table<LicenseParkCodeTargetResult> size="small" pagination={false} rowKey="targetId" scroll={{ x: 'max-content' }}
                  dataSource={state.results}
                  locale={{ emptyText: '尚无可核实的回填目标' }}
                  columns={[
                    {
                      title: '目标', dataIndex: 'source', width: 110,
                      render: (value: string, record: LicenseParkCodeTargetResult) => value === 'main'
                        ? '主子系统' : `延期第${(record.rowIndex ?? 0) + 1}项`,
                    },
                    { title: '审批编码', dataIndex: 'approvedCode', render: (value: string) => value || '—' },
                    { title: '正式编码', dataIndex: 'officialCode', render: (value: string) => value || '—' },
                    { title: '结果', dataIndex: 'status', render: (_value: string, record: LicenseParkCodeTargetResult) => record.message },
                  ]}
                />
                {canRetryParkCode(String(detail.feishu_status ?? ''), state)
                  && <Button loading={retryingParkCodeId === detail.id} disabled={retryingParkCodeId !== null}
                    onClick={() => void retryParkCode(String(detail.id))}>重试回填</Button>}
                <p className="text-xs text-muted-foreground">实际授权结果按原办理流程单独记录。</p>
              </section>;
            })()}
            <Descriptions className="mt-3" bordered column={2} items={[
              ['check_func', '申请功能'], ['other_func_name', '其他申请功能'],
              ['applicant_organization', '申请人所属部门/单位'], ['applicant_phone', '申请人联系方式'],
              ['contract_pro_name', 'ERP项目名'], ['contract_customer', '合同客户'],
              ['pro_sno', '项目编号'], ['pro_serial', '项目序列号'],
              ['valid_days', '有效天数'], ['develop_environment', '开发环境'],
            ].filter(([key]) => hasSavedValue(detail[key])).map(([key, label]) => ({
              key, label, children: savedText(detail[key]),
            })).concat(Array.isArray(detail.time_range) ? [{
              key: 'time_range', label: '起始时间', children: detail.time_range.map(savedDate).join(' 至 '),
            }] : detail.time_from || detail.time_to ? [{
              key: 'time_range', label: '起始时间', children: `${savedDate(detail.time_from)} 至 ${savedDate(detail.time_to)}`,
            }] : [])} />
            <SavedDetailRows label="其他申请延期子系统" value={detail.extension_projects} />
            <SavedDetailRows label="云通道明细" value={detail.channel_rows ?? detail.cloud_channel_rows ?? detail.cloud_channel_ids} />
            <SavedDetailRows label="申请人部门" value={detail.applicant_departments ?? detail.applicant_department_ids} />
            {detailDefinitionError && <Alert className="mt-3" type="warning" message={detailDefinitionError} />}
            {detail.approval_fields && typeof detail.approval_fields === 'object' &&
              Object.entries(detail.approval_fields).map(([id, value], index) => {
                const field = detailDefinition?.fields.find(item => item.id === id);
                return field ? <SavedApprovalField key={id} field={field} value={value}
                  path={`approval_fields.${id}`}
                  labels={(detail.approval_field_labels ?? {}) as Record<string, unknown>} />
                  : <SavedDetailRows key={id} label={`历史申请资料 ${index + 1}`} value={value} />;
              })}
            {Array.isArray(detail.file_list) && !licenseAttachmentsError(detail.file_list) && <section className="mt-3 space-y-2">
              <h3 className="text-sm font-medium">申请文件</h3>
              {(detail.file_list as LicenseAttachment[]).map(file => <TicketAttachment key={file.filePath} name={file.name} url={file.url} />)}
            </section>}
            {detail.authorization_result && <AuthorizationResult result={detail.authorization_result as LicenseAuthorizationResult} />}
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
          </>
        )}
      </Modal>
    </div>
  );
}

function AuthorizationResult({ result }: { result: LicenseAuthorizationResult }) {
  const files = [...(result.files ?? []), ...(result.channels ?? []).flatMap(channel => channel.file_list ?? [])];
  return <section className="mt-4 space-y-2 rounded border p-3">
    <h3 className="text-sm font-medium">{result.kind === 'platform' ? '平台开通记录' : '授权结果'}</h3>
    <p className="text-sm">{result.operatorName} · {result.completedAt}</p>
    {result.explanation && <p className="text-sm">{result.explanation}</p>}
    {!licenseAttachmentsError(files) && files.map(file =>
      <TicketAttachment key={file.filePath} name={file.name} url={file.url} />)}
  </section>;
}
