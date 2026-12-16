import { useEffect, useRef, useState } from 'react';
import { Alert, Form, Input, Select, Button, DatePicker, Modal, Skeleton } from 'antd';
import dayjs from 'dayjs';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import {
  type LicenseOptionData,
  type ServiceCompanyDirectory,
  LICENSE_APPLY_TYPE_FALLBACK,
  LICENSE_SOFTWARE_TYPE_FALLBACK,
  LICENSE_REG_TYPE_FALLBACK,
  LICENSE_REG_SOURCE_FALLBACK,
  LICENSE_MPGS_OPTIONS,
  LICENSE_CLOUD_OPTIONS,
  LICENSE_EXPIRY_OPTIONS,
  LICENSE_BRAND_OPTIONS,
  LICENSE_DAY_OPTIONS,
  LICENSE_DEV_ENV_OPTIONS,
  LICENSE_COOP_MODE_OPTIONS,
  LICENSE_FUNC_FALLBACK,
  LICENSE_CHANNEL_APPLY_REASONS,
  LICENSE_CHANNEL_ADJUST_REASONS,
  licenseVisibility,
} from '@shared/delivery-source/license.interface';
import { DepartmentSelect } from '@client/src/delivery/legacy/components/business-ui/department-select';
import { UserSelect } from '@client/src/delivery/legacy/components/business-ui/user-select';
import { licenseSubmissionError } from '@shared/delivery-source/license-validation';
import LicenseFileUpload from './LicenseFileUpload';
import type { BusinessRecord, ProjectResourceResult } from '@shared/api.interface';

/** 9527 合同台账搜索项（erp-contracts 接口返回） */
interface ErpContractOption {
  recordId: string;
  docNo: string;
  title: string;
  customerName: string | null;
  owner: string | null;
  salesName?: string | null;
}

interface ApprovalWidget {
  name?: string;
  type?: string;
  required?: boolean;
  visible?: boolean;
  option?: Array<{ text?: string; value?: string }>;
}

/** 9527 submitLicenseApply.vue 完整复刻：字段、枚举、显隐、校验全部对照 app.js 原始定义 */
export default function LicenseCreateForm() {
  const [form] = Form.useForm();
  const [attachmentUploading, setAttachmentUploading] = useState(false);
  const [subsystems, setSubsystems] = useState<BusinessRecord[]>([]);
  const [subsystemLoading, setSubsystemLoading] = useState(false);
  const [subsystemCursor, setSubsystemCursor] = useState<string>();
  const [subsystemSearch, setSubsystemSearch] = useState('');
  const [selectedSubsystem, setSelectedSubsystem] = useState<{ source: 'base'; id: string }>();
  const [selectedSubsystemRecord, setSelectedSubsystemRecord] = useState<BusinessRecord>();
  const subsystemRequest = useRef(0);
  const [serviceCompanyDirectory, setServiceCompanyDirectory] = useState<ServiceCompanyDirectory>();
  const [serviceCompanyLoading, setServiceCompanyLoading] = useState(false);
  const [serviceCompanyError, setServiceCompanyError] = useState('');
  const serviceCompanyRequest = useRef(0);
  const [approvalWidgets, setApprovalWidgets] = useState<ApprovalWidget[]>([]);
  const [approvalOptionsError, setApprovalOptionsError] = useState('');
  const approvalOptionsRequest = useRef(0);
  const [dict, setDict] = useState<LicenseOptionData | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false);
  // 9527 合同搜索选择（searchK3Contract 等价）：按项目名/合同号搜 ERP 合同台账，选中回填
  const [contractSearch, setContractSearch] = useState(''),
    [contractOpen, setContractOpen] = useState(false),
    [contractLoading, setContractLoading] = useState(false),
    [contractError, setContractError] = useState(''),
    [contractList, setContractList] = useState<ErpContractOption[]>([]);
  const contractRequest = useRef(0);
  const apply = Form.useWatch('apply_type', form) ?? 0,
    software = Form.useWatch('software_type', form),
    expiry = Form.useWatch('expire_time', form),
    brand = Form.useWatch('equipment_brand', form),
    environment = Form.useWatch('develop_environment', form),
    checkFunc: string[] = Form.useWatch('check_func', form) ?? [];
  const devEnvTest = environment === '测试环境';
  const show = licenseVisibility(apply, software, expiry, brand, devEnvTest);

  function approvalWidget(name: string) {
    return approvalWidgets.find(widget => widget.name === name && widget.visible !== false);
  }

  function approvalOptionItems(name: string) {
    return (approvalWidget(name)?.option ?? [])
      .filter(option => option.text && option.value)
      .map(option => ({ label: option.text as string, value: option.text as string }));
  }

  useEffect(() => {
    if (!show.serviceCompany) {
      setServiceCompanyDirectory(undefined);
      setServiceCompanyError('');
      return;
    }
    void loadServiceCompanies();
  }, [show.serviceCompany]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    http
      .post<{ data: LicenseOptionData }>('/api/delivery-migrated/software-licenses/options', { apply_type: apply })
      .then((r) => {
        const data = r.data.data;
        if (!Array.isArray(data?.software_type) || !Array.isArray(data?.apply_type) || !Array.isArray(data?.resign_type))
          throw Error();
        if (!cancelled) {
          setDict(data);
          if (apply === 1 && data.is_dealer)
            form.setFieldsValue({
              valid_days: 30,
              time_from: dayjs().format('YYYY-MM-DD'),
              time_to: dayjs().add(30, 'days').format('YYYY-MM-DD'),
              expire_time: 0,
            });
        }
      })
      .catch(() => {
        // 9527 行为对齐：字典不可用时用静态兜底表，不阻断表单
        if (!cancelled)
          setDict({
            apply_type: LICENSE_APPLY_TYPE_FALLBACK.map((i) => i.name),
            resign_source: LICENSE_REG_SOURCE_FALLBACK,
            software_type: LICENSE_SOFTWARE_TYPE_FALLBACK,
            resign_type: LICENSE_REG_TYPE_FALLBACK,
            func_list: LICENSE_FUNC_FALLBACK,
            is_dealer: false,
          });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apply, form]);

  useEffect(() => {
    const request = ++approvalOptionsRequest.current;
    setApprovalWidgets([]);
    setApprovalOptionsError('');
    http
      .get<{ widgets: ApprovalWidget[] }>(`/api/delivery-migrated/software-licenses/approval-options?apply_type=${apply}`)
      .then((response) => {
        if (request !== approvalOptionsRequest.current || !Array.isArray(response.data.widgets)) throw Error();
        setApprovalWidgets(response.data.widgets);
      })
      .catch((failure) => {
        if (request !== approvalOptionsRequest.current) return;
        setApprovalWidgets([]);
        setApprovalOptionsError(getErrorMessage(failure, '生产审批选项读取失败，请刷新后重试'));
      });
  }, [apply]);

  /** 9527 changeApplyType：特批授权固定注册类型名；平台功能清注册性质与功能 */
  function changeApplyType(val: number) {
    setSelectedSubsystem(undefined);
    setSelectedSubsystemRecord(undefined);
    form.setFieldsValue({
      subsystem_id: undefined,
      pro_name: undefined,
      related_project_name: undefined,
      park_code: undefined,
      software_type: undefined,
      resign_type: undefined,
      resign_type_name: val === 1 ? '特殊注册' : undefined,
      mpgsType: undefined,
      cloudAccesstype: undefined,
      check_func: [],
      applicant_unit_name: undefined,
      applicant_departments: undefined,
      dealer_name: undefined,
      applicant_contact: undefined,
      follow_up_contact_ids: undefined,
      salesman_contact_ids: undefined,
      project_cooperation_mode: undefined,
      meets_ten_parks: undefined,
      confirmed_open: undefined,
      authorization_description: undefined,
      valid_days: undefined,
    });
  }

  async function searchSubsystems(search: string, cursor?: string) {
    const request = ++subsystemRequest.current;
    setSubsystemLoading(true);
    try {
      const response = await http.get<ProjectResourceResult>('/api/delivery-migrated/software-licenses/subsystems', {
        params: { search, cursor, pageSize: 20 },
      });
      if (request !== subsystemRequest.current) return;
      setSubsystems(previous => cursor ? [...previous, ...response.data.items] : response.data.items);
      setSubsystemCursor(response.data.nextCursor);
    } catch (failure) {
      if (request === subsystemRequest.current) setError(getErrorMessage(failure, '正式子系统读取失败，请重试'));
    } finally {
      if (request === subsystemRequest.current) setSubsystemLoading(false);
    }
  }

  function chooseSubsystem(id: string) {
    const item = subsystems.find(record => record.id === id);
    if (!item) return;
    const softwareName = String(item.values['软件类型'] ?? '').trim();
    const softwareType = dict?.software_type.find(option => option.name.toLowerCase() === softwareName.toLowerCase());
    setSelectedSubsystem({ source: 'base', id });
    setSelectedSubsystemRecord(item);
    form.setFieldsValue({
      pro_name: item.name,
      related_project_name: (item.labels['所属项目'] ?? []).join('、'),
      park_code: String(item.values['业务系统parkcode'] ?? ''),
      software_type: softwareType?.id,
    });
    setError(softwareType ? '' : '所选子系统的软件类型缺少授权字典映射，请先补齐映射');
  }

  async function loadServiceCompanies() {
    const request = ++serviceCompanyRequest.current;
    setServiceCompanyLoading(true);
    setServiceCompanyError('');
    try {
      const response = await http.get<ServiceCompanyDirectory>('/api/delivery-migrated/software-licenses/service-companies');
      if (request !== serviceCompanyRequest.current) return;
      setServiceCompanyDirectory(response.data);
      const selected = String(form.getFieldValue('service_company') ?? '').trim();
      if (selected && !response.data.companies.includes(selected)) form.setFieldsValue({ service_company: undefined });
    } catch (failure) {
      if (request === serviceCompanyRequest.current) {
        setServiceCompanyDirectory(undefined);
        setServiceCompanyError(getErrorMessage(failure, '服务单位目录读取失败，请重试'));
      }
    } finally {
      if (request === serviceCompanyRequest.current) setServiceCompanyLoading(false);
    }
  }
  /** 9527 changeSoftwareType：非 MQTT 清空通道 */
  function changeSoftwareType(val: number) {
    if (val !== 2) form.setFieldsValue({ channel_result: [] });
  }
  /** 9527 changeDaysFunc */
  function changeDays(days: number) {
    form.setFieldsValue({
      time_from: dayjs().format('YYYY-MM-DD'),
      time_to: dayjs().add(days, 'days').format('YYYY-MM-DD'),
      expire_time: 0,
    });
  }
  /** 9527 changeExpireFunc：永久=2999-01-01 */
  function changeExpire(val: number) {
    if (val === -1)
      form.setFieldsValue({
        time_from: dayjs().format('YYYY-MM-DD'),
        time_to: '2999-01-01',
        valid_days: -1,
      });
    else form.setFieldsValue({ time_to: undefined, valid_days: 0 });
  }
  /** 9527 getValidDays：限时日期段回填天数 */
  function changeRange(dates: unknown) {
    const d = dates as [dayjs.Dayjs, dayjs.Dayjs] | null;
    form.setFieldsValue({
      time_from: d?.[0]?.format('YYYY-MM-DD'),
      time_to: d?.[1]?.format('YYYY-MM-DD'),
      valid_days: d ? d[1].diff(d[0], 'days') : 0,
    });
  }

  /** 9527 search_contract：打开合同搜索时按当前关键词拉 ERP 合同台账 */
  async function searchContracts(keyword: string) {
    const request = ++contractRequest.current;
    setContractLoading(true);
    setContractError('');
    try {
      const r = await http.get<{ items: ErpContractOption[] }>('/api/delivery-migrated/delivery/erp-contracts', {
        params: { keyword, page: 1, pageSize: 30 },
      });
      if (request === contractRequest.current) setContractList(r.data.items ?? []);
    } catch (failure) {
      if (request === contractRequest.current) {
        setContractList([]);
        setContractError(getErrorMessage(failure, 'ERP合同读取失败，请重试'));
      }
    } finally {
      if (request === contractRequest.current) setContractLoading(false);
    }
  }

  /** 9527 setting_contract：选中合同回填合同编号/ERP项目名/客户/销售方 + 销售负责人 */
  function chooseContract(item: ErpContractOption) {
    const salesName = String(item.salesName ?? item.owner ?? '').trim();
    form.setFieldsValue({
      contract_code: item.docNo,
      contract_pro_name: item.title,
      contract_customer: item.customerName ?? '',
      contract_seller: salesName,
      seller_user: salesName,
    });
    setContractOpen(false);
  }

  async function submit() {
    const v = await form.validateFields();
    const msg = licenseSubmissionError(v);
    if (approvalOptionsError) {
      setError(approvalOptionsError);
      return;
    }
    if (msg) {
      setError(msg);
      return;
    }
    setError('');
    // 9527：常规授权+智泊云 → 确认弹窗（继续申请必须备注原因）
    if (apply === 0 && software === 3) {
      Modal.confirm({
        title: '提示',
        content:
          '温馨提醒：根据2023年7月28日《关于智汇云新车场上线的通知》，从2023年8月1日开始，云车场新项目默认上线智汇云，如有特定功能场景需求申请智泊云请备注具体原因，经我司专业技术判定后决定是否发放智泊云激活码。',
        okText: '返回更改为智汇云',
        cancelText: '继续申请智泊云',
        onOk: () => undefined,
        onCancel: () => {
          if (!v.remark) setError('申请智泊云请备注具体原因');
          else void doSubmit(v);
        },
      });
      return;
    }
    void doSubmit(v);
  }
  async function doSubmit(v: Record<string, unknown>) {
    setLoading(true);
    try {
      const r = await http.post<{ data?: { license_code?: string } }>(
        '/api/delivery-migrated/software-licenses/submit',
        { ...v, subsystem_ref: selectedSubsystem },
      );
      Modal.success({
        title: '提交成功',
        content: r.data.data?.license_code
          ? `申请编号 ${r.data.data.license_code}，飞书审批已发起，请在飞书待办中查看进度`
          : '飞书审批已发起，请在飞书待办中查看进度',
      });
      form.resetFields();
    } catch (e) {
      const message =
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        '提交失败，请稍后重试';
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  const select = (
    name: string,
    label: string,
    options: Array<{ label: string; value: string | number }>,
    required = true,
    disabled = false,
  ) => (
    <Form.Item
      name={name}
      label={label}
      required={required}
      rules={required ? [{ required: true, message: `请选择${label}` }] : []}
    >
      <Select options={options} disabled={disabled} loading={loading} placeholder="请选择" />
    </Form.Item>
  );
  const input = (name: string, label: string, disabled = false, required = false) => (
    <Form.Item
      name={name}
      label={label}
      required={required}
      rules={required ? [{ required: true, message: `请输入${label}` }] : []}
    >
      <Input disabled={disabled} />
    </Form.Item>
  );

  const applyTypeOptions =
    dict?.apply_type
      .map((label, value) => ({ label, value }))
      .filter((o) => [0, 1, 2].includes(o.value)) ??
    LICENSE_APPLY_TYPE_FALLBACK.map((i) => ({ label: i.name, value: i.id }));
  const softwareOptions = (dict?.software_type ?? LICENSE_SOFTWARE_TYPE_FALLBACK).map((item) => ({
    label: item.name,
    value: item.id,
  }));
  const regTypeOptions = (dict?.resign_type ?? LICENSE_REG_TYPE_FALLBACK).map((label, value) => ({ label, value }));
  const funcOptions = (dict?.func_list ?? LICENSE_FUNC_FALLBACK).map((value) => ({ label: value, value }));
  const applicantUnitOptions = approvalOptionItems('艾服务申请人所属部门/单位信息');
  const checkFuncOptions = approvalOptionItems('申请功能');
  const tenParkOptions = approvalOptionItems('是否达到10个车场');
  const confirmedOpenOptions = approvalOptionItems('是否确认开通');
  const programOptions = approvalOptionItems('关联小程序类型');
  const channelApplyOptions = approvalOptionItems('非艾支付渠道申请/进件入口申请原因');
  const channelAdjustOptions = approvalOptionItems('支付渠道调整申请原因');

  return (
    <Form form={form} layout="vertical" initialValues={{ apply_type: undefined }} preserve={false}>
      {error && <Alert type="warning" message={error} className="mb-4" closable onClose={() => setError('')} />}
      <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
        <Form.Item name="apply_type" label="申请类型" required rules={[{ required: true, message: '请选择申请类型' }]}>
          <Select options={applyTypeOptions} loading={loading} placeholder="请选择" onChange={changeApplyType} />
        </Form.Item>
        {show.devEnv && select('develop_environment', '开发环境', LICENSE_DEV_ENV_OPTIONS)}
        <Form.Item
          name="applicant_unit_name"
          label="申请人所属部门/单位信息"
          required
          rules={[{ required: true, message: '请选择申请人所属部门/单位信息' }]}
        >
          {apply === 2
            ? <Input placeholder="按审批流程填写申请人所属单位" />
            : <Select options={applicantUnitOptions} placeholder="读取当前生产审批选项" loading={!approvalWidgets.length} />}
        </Form.Item>
        {apply < 2 && (
          <Form.Item
            name="applicant_departments"
            label="部门"
            required
            rules={[{ required: true, message: '请选择申请人部门' }]}
          >
            <DepartmentSelect multiple placeholder="选择飞书部门" />
          </Form.Item>
        )}
        <Form.Item
          name="dealer_name"
          label="经销商名称"
          required={apply < 2}
          rules={apply < 2 ? [{ required: true, message: '请输入经销商名称' }] : []}
        >
          <Input />
        </Form.Item>
        <Form.Item
          name="applicant_contact"
          label="申请人联系方式"
          required
          rules={[{ required: true, message: '请输入申请人联系方式' }]}
        >
          <Input />
        </Form.Item>
        {apply < 2 && (
          <Form.Item
            name="follow_up_contact_ids"
            label="日常跟进人员"
            required
            rules={[{ required: true, message: '请选择日常跟进人员' }]}
          >
            <UserSelect accountType="apaas" valueType="string" placeholder="选择平台账号" />
          </Form.Item>
        )}
        {!devEnvTest && <Form.Item name="subsystem_id" label="子系统名称" required rules={[{ required: true, message: '请选择正式子系统' }]}>
          <Select showSearch filterOption={false} loading={subsystemLoading}
            placeholder="搜索正式子系统名称或ParkCode"
            onOpenChange={open => { if (open && !subsystems.length) void searchSubsystems(subsystemSearch); }}
            onSearch={search => { setSubsystemSearch(search); void searchSubsystems(search); }}
            onSelect={chooseSubsystem}
            onPopupScroll={event => {
              const element = event.currentTarget;
              if (subsystemCursor && !subsystemLoading && element.scrollTop + element.clientHeight >= element.scrollHeight - 12)
                void searchSubsystems(subsystemSearch, subsystemCursor);
            }}
            options={(selectedSubsystemRecord && !subsystems.some(item => item.id === selectedSubsystemRecord.id)
              ? [selectedSubsystemRecord, ...subsystems] : subsystems).map(item => ({
              value: item.id, label: item.name + ' · ' + (item.labels['所属项目'] ?? []).join('、'),
            }))} />
        </Form.Item>}
        {!devEnvTest && <Form.Item name="pro_name" hidden><Input /></Form.Item>}
        {show.proNameTestEnv && input('pro_name', '子系统名称', false, true)}
        {show.relatedProject && input('related_project_name', '关联项目', true)}
        {show.software && select('software_type', '软件类型', softwareOptions, true, false)}
        {show.mpgs && select('mpgsType', 'MPGS类型', LICENSE_MPGS_OPTIONS)}
        {show.cloud && select('cloudAccesstype', '云门禁类型', LICENSE_CLOUD_OPTIONS)}
        {show.seller && input('seller_user', '销售负责人', true, true)}
        {show.sellerTestEnv && input('seller_user', '销售负责人', true)}
        {show.serviceCompany && <div>
          <Form.Item name="service_company" label="服务单位" required rules={[{ required: true, message: '请选择服务单位' }]}>
            <Select
              showSearch
              allowClear
              filterOption={(input, option) => String(option?.label ?? '').toLowerCase().includes(input.toLowerCase())}
              loading={serviceCompanyLoading}
              options={(serviceCompanyDirectory?.companies ?? []).map(name => ({ label: name, value: name }))}
              notFoundContent={serviceCompanyLoading
                ? <Skeleton.Input active block style={{ width: 220 }} />
                : serviceCompanyError || '无可用服务单位'}
              placeholder="选择9527目录中的服务单位"
            />
          </Form.Item>
          <div role="status" aria-live="polite" className="mb-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {serviceCompanyLoading
              ? <span>正在读取9527服务单位目录…</span>
              : serviceCompanyError
                ? (<><span>{serviceCompanyError}</span><Button size="small" type="link" onClick={() => void loadServiceCompanies()}>重试</Button></>)
                : serviceCompanyDirectory
                  ? <span>已加载9527目录 {serviceCompanyDirectory.companies.length} 项（{serviceCompanyDirectory.fetchedAt}）</span>
                  : <span>尚未加载服务单位目录。</span>}
          </div>
        </div>}
        {show.parkCode && input('park_code', '车场编码', true)}
        {show.coopMode && select('project_cooperation_mode', '项目合作模式', LICENSE_COOP_MODE_OPTIONS)}
        {show.registration && select('resign_type', '注册类型', regTypeOptions, apply === 0)}
        {show.specialRegistration && (
          <Form.Item label="注册类型" required>
            <Input value="特殊注册" disabled />
          </Form.Item>
        )}
        {show.extensionProjects && input('extension_projects', '其他申请延期子系统')}
        {show.contractCode && (
          <Form.Item name="contract_code" label="合同信息" required rules={[{ required: true, message: '请选择合同信息' }]}>
            <Select
              showSearch
              filterOption={false}
              open={contractOpen}
              onOpenChange={(open) => {
                setContractOpen(open);
                if (open && contractList.length === 0) void searchContracts(contractSearch);
              }}
              onSearch={(keyword) => {
                setContractSearch(keyword);
                void searchContracts(keyword);
              }}
              onSelect={(_, option: { item: ErpContractOption }) => chooseContract(option.item)}
              options={contractList.map((item) => ({
                value: item.docNo,
                label: `${item.docNo} · ${item.title}${item.customerName ? `（${item.customerName}）` : ''}`,
                item,
              }))}
              notFoundContent={contractLoading ? <Skeleton.Input active block style={{ width: 220 }} /> : contractError || '无匹配合同'}
              placeholder="输入项目名/合同号搜索 ERP 合同"
              loading={contractLoading}
            />
          </Form.Item>
        )}
        {show.erpProName && input('contract_pro_name', 'ERP项目名', true)}
        {show.brand && select('equipment_brand', '设备品牌', LICENSE_BRAND_OPTIONS)}
        {show.otherBrand && input('equipment_brand_other', '设备其他品牌', false, true)}
        {show.openTime && (
          <Form.Item
            name="time_range"
            label="开通起始时间"
            required
            rules={[{ required: true, message: '请选择起始时间' }]}
          >
            <DatePicker.RangePicker className="w-full" onChange={changeRange} />
          </Form.Item>
        )}
        {show.projectNumber && input('pro_sno', '项目编号', false, true)}
        {show.projectSerial && input('pro_serial', '项目序列号')}
        {show.expiry && (
          <Form.Item
            name="expire_time"
            label="授权时间"
            required
            rules={[{ required: true, message: '请选择授权时间' }]}
          >
            <Select options={LICENSE_EXPIRY_OPTIONS} onChange={changeExpire} placeholder="请选择" />
          </Form.Item>
        )}
        {show.mac && input('mac_addr', 'MAC地址', false, true)}
        {show.dateRange && (
          <Form.Item
            name="time_range"
            label="起始时间"
            required
            rules={[{ required: true, message: '请选择起始时间' }]}
          >
            <DatePicker.RangePicker className="w-full" onChange={changeRange} />
          </Form.Item>
        )}
        {show.days && (
          <Form.Item
            name="valid_days"
            label="有效天数"
            required
            rules={[{ required: true, message: '请选择有效天数' }]}
          >
            <Select disabled={dict?.is_dealer} options={LICENSE_DAY_OPTIONS} onChange={changeDays} placeholder="请选择" />
          </Form.Item>
        )}
        {approvalWidget('申请功能') && (
          <>
            <Form.Item
              name="check_func"
              label="申请功能"
              rules={[{
                validator: (_rule, value: unknown) =>
                  Array.isArray(value) && value.length > 0
                    ? Promise.resolve()
                    : Promise.reject(new Error('请选择申请功能')),
              }]}
            >
              <Select mode="multiple" options={checkFuncOptions.length ? checkFuncOptions : funcOptions} placeholder="读取当前生产审批选项" />
            </Form.Item>
            {checkFunc.includes('非艾支付渠道申请') && (
              <Form.Item
                name="channel_apply_reason"
                label="非艾支付渠道申请原因"
                required
                rules={[{ required: true, message: '请选择原因' }]}
              >
                <Select
                  options={channelApplyOptions.length
                    ? channelApplyOptions
                    : LICENSE_CHANNEL_APPLY_REASONS.map(({ label }) => ({ label, value: label }))}
                  placeholder="读取当前生产审批选项"
                />
              </Form.Item>
            )}
            {checkFunc.includes('支付渠道调整申请') && (
              <Form.Item
                name="channel_adjust_reason"
                label="支付渠道调整申请原因"
                required
                rules={[{ required: true, message: '请选择原因' }]}
              >
                <Select
                  options={(channelAdjustOptions.length
                    ? channelAdjustOptions
                    : LICENSE_CHANNEL_ADJUST_REASONS.map(({ label }) => ({ label, value: label }))
                  ).filter((option) => option.value !== '其他')}
                  placeholder="读取当前生产审批选项"
                />
              </Form.Item>
            )}
            {checkFunc.includes('非艾支付支付服务') && (
              <Form.Item
                name="customer_private_flag"
                label="客户使用私人账号"
                required
                rules={[{ required: true, message: '请选择' }]}
              >
                <Select
                  options={[
                    { label: '是', value: '是' },
                    { label: '否', value: '否' },
                  ]}
                  placeholder="请选择"
                />
              </Form.Item>
            )}
            {checkFunc.includes('【付费】MPGS反向寻车小程序') && (
              <Form.Item
                name="programs_type"
                label="关联小程序类型"
                required
                rules={[{ required: true, message: '请选择小程序类型' }]}
              >
                <Select options={programOptions} placeholder="读取当前生产审批选项" />
              </Form.Item>
            )}
          </>
        )}
        {show.proUser && input('pro_user', '项目负责人', false, true)}
        {show.operatorName && input('operator_name', '车场运营商名称', false, true)}
        {apply === 2 && (
          <>
            <Form.Item
              name="salesman_contact_ids"
              label="业务员（平台账号）"
              required
              rules={[{ required: true, message: '请选择业务员平台账号' }]}
            >
              <UserSelect accountType="apaas" valueType="string" placeholder="选择业务员" />
            </Form.Item>
            <Form.Item
              name="meets_ten_parks"
              label="是否达到10个车场"
              required
              rules={[{ required: true, message: '请选择是否达到10个车场' }]}
            >
              <Select options={tenParkOptions} placeholder="读取当前生产审批选项" />
            </Form.Item>
            <Form.Item
              name="confirmed_open"
              label="是否确认开通"
              required
              rules={[{ required: true, message: '请选择是否确认开通' }]}
            >
              <Select options={confirmedOpenOptions} placeholder="读取当前生产审批选项" />
            </Form.Item>
          </>
        )}
        <Form.Item
          name="authorization_description"
          label="授权说明"
          required
          rules={[{ required: true, message: '请输入授权说明' }]}
        >
          <Input.TextArea rows={3} />
        </Form.Item>
        {show.channels && (
          <Form.Item label="申请通道" required>
            <Alert message="通道明细接口尚未接通（9527 按 get_channel_by_pro_id 拉取并勾选填 MAC）" />
          </Form.Item>
        )}
        <Form.Item name="remark" label="备注">
          <Input.TextArea />
        </Form.Item>
        {show.file && (
          <Form.Item
            name="file_list"
            label="申请文件"
            rules={apply === 4 ? [{ required: true, message: '请上传申请文件' }] : []}
          >
            <LicenseFileUpload disabled={loading} onUploadingChange={setAttachmentUploading} />
          </Form.Item>
        )}
        {apply === 3 && (
          <Form.Item
            name="applyOnlineUrl"
            label="开放平台申请"
            required
            rules={[{ required: true, message: '请点击开放平台申请按钮' }]}
          >
            <Button disabled>开放平台申请（待接入）</Button>
          </Form.Item>
        )}
      </div>
      <Button type="primary" loading={loading} disabled={attachmentUploading} onClick={submit}>
        提交申请（将自动发起飞书审批）
      </Button>
    </Form>
  );
}
