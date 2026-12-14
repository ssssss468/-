import { useEffect, useState } from 'react';
import { Alert, Form, Input, Select, Button, DatePicker, Modal, Skeleton } from 'antd';
import dayjs from 'dayjs';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import {
  type LicenseOptionData,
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
  LICENSE_FUNC_EXCLUSIVE,
  licenseVisibility,
} from '@shared/delivery-source/license.interface';

/** 9527 合同台账搜索项（erp-contracts 接口返回） */
interface ErpContractOption {
  recordId: string;
  docNo: string;
  title: string;
  customerName: string | null;
  owner: string | null;
  salesName?: string | null;
}

/** 9527 submitLicenseApply.vue 完整复刻：字段、枚举、显隐、校验全部对照 app.js 原始定义 */
export default function LicenseCreateForm() {
  const [form] = Form.useForm();
  const [dict, setDict] = useState<LicenseOptionData | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false);
  // 9527 合同搜索选择（searchK3Contract 等价）：按项目名/合同号搜 ERP 合同台账，选中回填
  const [contractSearch, setContractSearch] = useState(''),
    [contractOpen, setContractOpen] = useState(false),
    [contractLoading, setContractLoading] = useState(false),
    [contractList, setContractList] = useState<ErpContractOption[]>([]);
  const apply = Form.useWatch('apply_type', form) ?? 0,
    software = Form.useWatch('software_type', form),
    expiry = Form.useWatch('expire_time', form),
    brand = Form.useWatch('equipment_brand', form),
    environment = Form.useWatch('develop_environment', form),
    resignType = Form.useWatch('resign_type', form),
    checkFunc: string[] = Form.useWatch('check_func', form) ?? [],
    channelApplyReason = Form.useWatch('channel_apply_reason', form),
    channelAdjustReason = Form.useWatch('channel_adjust_reason', form);
  const devEnvTest = environment === '测试环境';
  const show = licenseVisibility(apply, software, expiry, brand, devEnvTest);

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

  /** 9527 changeApplyType：特批授权固定注册类型名；平台功能清注册性质与功能 */
  function changeApplyType(val: number) {
    form.setFieldsValue({
      software_type: undefined,
      resign_type: undefined,
      resign_type_name: val === 1 ? '特殊注册' : undefined,
      mpgsType: undefined,
      cloudAccesstype: undefined,
      check_func: [],
      valid_days: undefined,
    });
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
    setContractLoading(true);
    try {
      const r = await http.get<{ items: ErpContractOption[] }>('/api/delivery-migrated/delivery/erp-contracts', {
        params: { keyword, page: 1, pageSize: 30 },
      });
      setContractList(r.data.items ?? []);
    } catch {
      setContractList([]);
    } finally {
      setContractLoading(false);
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

  /** 9527 testForm 逐条复刻（返回错误文案，null=通过） */
  function testForm(v: Record<string, unknown>): string | null {
    const s = (k: string) => (v[k] === undefined || v[k] === null ? '' : String(v[k]));
    const funcList = (v.check_func as string[]) ?? [];
    if (s('apply_type') === '') return '请选择申请类型';
    if (apply === 3 && s('develop_environment') === '') return '请选择开发环境';
    if (s('software_type') === '' && !devEnvTest) return '请选择软件类型';
    if ([0, 1].includes(apply) && software === 1 && !v.mpgsType) return '请选择MPGS类型';
    if ([0, 1].includes(apply) && software === 8 && !v.cloudAccesstype) return '请选择云门禁类型';
    if (s('seller_user') === '' && !devEnvTest) return '请先完善项目信息-合同信息-销售负责人';
    if ((s('pro_name') === '' || !v.subsystem_id) && !(apply === 3 && devEnvTest)) return '请输入子系统名称';
    if (apply === 3 && s('pro_name') === '') return '请输入子系统名称';
    if (apply === 3 && !v.project_cooperation_mode) return '请选择项目合作模式';
    if (s('resign_type') === '' && apply === 0) return '请选择注册类型';
    if ([0, 1].includes(apply) && [0, 1].includes(software ?? -1)) {
      if (s('mac_addr') === '') return '请输入mac地址';
      if (s('mac_addr').trim().split(' ').length > 1) return `[${s('mac_addr')}]地址格式有误，只能输入一个`;
    }
    if ((!v.service_company || s('service_company') === '') && apply !== 3) return '请输入服务单位';
    // 平台功能互斥（9527 原文规则）
    if (apply === 2 && funcList.length > 1) {
      if (funcList.some((f) => LICENSE_FUNC_EXCLUSIVE.slice(0, 3).includes(f)))
        return '此功能不允许与其他功能同时申请';
      if (funcList.includes('非艾支付支付服务')) return '【非艾支付支付服务】需单独申请';
      if (funcList.some((f) => f.includes('云托管服务'))) return '【云托管服务】需单独申请';
    }
    if (apply === 2 && funcList.includes('非艾支付支付服务') && s('customer_private_flag') === '')
      return '请选择客户是否使用私人账号';
    if (apply === 2 && funcList.includes('【付费】MPGS反向寻车小程序') && s('programs_type') === '')
      return '请选择关联小程序类型';
    if (apply === 2 && !s('other_func_name') && funcList.length === 0) return '请选择申请功能或填写其他申请功能';
    if (apply === 1 && s('valid_days') === '') return '请选择有效天数';
    if (apply === 2 && !v.time_range) return '请选择起始时间';
    if (apply === 0) {
      if (!v.time_range && v.expire_time === 0) return '请选择起始时间';
      if (v.expire_time === undefined || v.expire_time === '') return '请选择授权时间';
    }
    if (apply !== 2 && software === 5 && s('pro_sno') === '') return '请输入项目编号';
    if (s('contract_code') === '' && !devEnvTest) return '请选择合同信息';
    if (apply !== 2 && software === 2) {
      const ch = (v.channel_result as Array<{ channel_mac?: string }>) ?? [];
      if (!ch.length) return '请选择申请通道并点击填写mac地址';
      if (ch.some((c) => !c.channel_mac)) return '所选通道mac地址不能为空';
    }
    if (apply === 3 && s('operator_name') === '') return '请输入车场运营商';
    if (apply === 3 && devEnvTest && s('pro_user') === '') return '请输入项目负责人';
    if (apply === 4 && !v.file_list) return '请上传申请文件';
    if (apply === 3 && s('applyOnlineUrl') === '') return '请点击开放平台申请按钮';
    if (apply === 2) {
      if (funcList.includes('非艾支付渠道申请') && (channelApplyReason === undefined || channelApplyReason === ''))
        return '请选择非艾支付渠道申请原因';
      if (channelApplyReason === 6 && !s('remark')) return '请填写非艾支付渠道申请原因';
      if (funcList.includes('非艾支付渠道申请') && !v.file_list) return '请上传申请文件';
      if (funcList.includes('支付渠道调整申请')) {
        if (channelAdjustReason === undefined || channelAdjustReason === '') return '请选择支付渠道调整申请原因';
        if (channelAdjustReason === 5 && !s('remark')) return '请填写支付渠道调整申请原因';
        if (!v.file_list) return '请上传申请文件';
      }
    }
    if (apply === 0 && resignType === 1) {
      const ext = (v.extension_projects as Array<{ pro_name?: string }>) ?? [];
      if (ext.some((p) => p.pro_name === s('pro_name'))) return '其他延期项目不能包含主项目';
    }
    return null;
  }

  async function submit() {
    const v = await form.validateFields();
    const msg = testForm(v);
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
        v,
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

  return (
    <Form form={form} layout="vertical" initialValues={{ apply_type: undefined }} preserve={false}>
      {error && <Alert type="warning" message={error} className="mb-4" closable onClose={() => setError('')} />}
      <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
        <Form.Item name="apply_type" label="申请类型" required rules={[{ required: true, message: '请选择申请类型' }]}>
          <Select options={applyTypeOptions} loading={loading} placeholder="请选择" onChange={changeApplyType} />
        </Form.Item>
        {show.devEnv && select('develop_environment', '开发环境', LICENSE_DEV_ENV_OPTIONS)}
        {!devEnvTest && input('pro_name', '子系统名称', false, true)}
        {show.proNameTestEnv && input('pro_name', '子系统名称', false, true)}
        {show.relatedProject && input('related_project_name', '关联项目', true)}
        {show.software && select('software_type', '软件类型', softwareOptions, true, false)}
        {show.mpgs && select('mpgsType', 'MPGS类型', LICENSE_MPGS_OPTIONS)}
        {show.cloud && select('cloudAccesstype', '云门禁类型', LICENSE_CLOUD_OPTIONS)}
        {show.seller && input('seller_user', '销售负责人', true, true)}
        {show.sellerTestEnv && input('seller_user', '销售负责人', true)}
        {show.serviceCompany && select('service_company', '服务单位', [], true, true)}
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
              notFoundContent={contractLoading ? <Skeleton.Input active block style={{ width: 220 }} /> : '无匹配合同'}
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
        {show.func && (
          <>
            <Form.Item name="check_func" label="申请功能" rules={[{ required: true, message: '请选择申请功能' }]}>
              <Select mode="multiple" options={funcOptions} placeholder="请选择" />
            </Form.Item>
            <Form.Item name="other_func_name" label="其他申请功能">
              <Input />
            </Form.Item>
            {checkFunc.includes('非艾支付渠道申请') && (
              <Form.Item
                name="channel_apply_reason"
                label="非艾支付渠道申请原因"
                required
                rules={[{ required: true, message: '请选择原因' }]}
              >
                <Select options={LICENSE_CHANNEL_APPLY_REASONS} placeholder="请选择" />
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
                  options={LICENSE_CHANNEL_APPLY_REASONS.filter((r) => r.value !== 6)}
                  placeholder="请选择"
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
                <Select
                  options={[
                    { label: '艾科小程序', value: '艾科小程序' },
                    { label: '客户小程序', value: '客户小程序' },
                  ]}
                  placeholder="请选择"
                />
              </Form.Item>
            )}
          </>
        )}
        {show.proUser && input('pro_user', '项目负责人', false, true)}
        {show.operatorName && input('operator_name', '车场运营商名称', false, true)}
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
            <Button disabled>上传（文件服务待接入）</Button>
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
      <Button type="primary" loading={loading} onClick={submit}>
        提交申请（将自动发起飞书审批）
      </Button>
    </Form>
  );
}
