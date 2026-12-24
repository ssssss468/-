import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Form, Input, Select, Button, DatePicker, Modal, AutoComplete, Tabs } from 'antd';
import dayjs from 'dayjs';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { erpContractStatusLabel, erpContractStatusRejectMessage } from '@shared/delivery-source/erp-contract-status';
import {
  type LicenseOptionData,
  LICENSE_APPLY_TYPE_FALLBACK,
  LICENSE_MPGS_OPTIONS,
  LICENSE_CLOUD_OPTIONS,
  LICENSE_EXPIRY_OPTIONS,
  LICENSE_BRAND_OPTIONS,
  LICENSE_DAY_OPTIONS,
  LICENSE_DEV_ENV_OPTIONS,
  LICENSE_COOP_MODE_OPTIONS,
  LICENSE_CHANNEL_APPLY_REASONS,
  LICENSE_CHANNEL_ADJUST_REASONS,
  normalizeLicenseSoftwareName,
  licenseVisibility,
} from '@shared/delivery-source/license.interface';
import { licenseSubmissionError, exclusiveFunction, needsCloudChannels, licenseErpAvailable } from '@shared/delivery-source/license-validation';
import { ApplicationChannels, ApplicationLink, ErpOrders, type OpenMaterials } from './LicenseMaterials';
import LicenseFileUpload from './LicenseFileUpload';
import LicenseApprovalFields from './LicenseApprovalFields';
import {
  licenseApprovalSubmissionFields,
  type LicenseApprovalDefinition,
} from '@shared/delivery-source/license-approval-fields';
import type { BusinessRecord, ProjectResourceResult } from '@shared/api.interface';
import { normalizeSubsystemRecordCounts, subsystemRecordOptionLabel } from '@shared/subsystem-display';
import { Plus, Pencil } from 'lucide-react';
import SubsystemCreateDialog from '@client/src/delivery/legacy/pages/subsystems/SubsystemCreateDialog';

/** 9527 合同台账搜索项（erp-contracts 接口返回） */
interface ErpContractOption {
  recordId: string;
  docNo: string;
  title: string;
  customerName: string | null;
  approvalStatus?: string;
  owner: string | null;
  salesName?: string | null;
}

const api = '/api/delivery-migrated/software-licenses/';
interface SourceContext {
  pro_name: string; software: string; park_code: string; related_project_id?: string; related_project_name?: string;
  seller_user: string; service_company: string; contracts: ErpContractOption[]; current?: ErpContractOption;
}
const DROPDOWN_CACHE_MS = 60_000;
interface SubsystemOptionsPage { items: BusinessRecord[]; nextCursor?: string }
const subsystemOptionsCache = new Map<string, { expires: number; value: SubsystemOptionsPage }>();
const subsystemOptionsPending = new Map<string, Promise<SubsystemOptionsPage>>();
function loadSubsystemOptions(projectId: string, search: string, cursor?: string): Promise<SubsystemOptionsPage> {
  const keyword = search.trim();
  const key = [projectId, keyword, cursor ?? ''].join('|');
  const cached = subsystemOptionsCache.get(key);
  if (cached && cached.expires > Date.now()) return Promise.resolve(cached.value);
  const pending = subsystemOptionsPending.get(key);
  if (pending) return pending;
  const request = http.get<{ items: BusinessRecord[]; nextCursor?: string }>('/api/delivery-migrated/software-licenses/subsystems', {
    params: { search: keyword, cursor, pageSize: 20, projectId: projectId || undefined },
  }).then(response => {
    const value = {
      items: Array.isArray(response.data.items) ? response.data.items : [],
      nextCursor: response.data.nextCursor,
    };
    if (subsystemOptionsCache.size >= 100) subsystemOptionsCache.clear();
    subsystemOptionsCache.set(key, { expires: Date.now() + DROPDOWN_CACHE_MS, value });
    return value;
  });
  subsystemOptionsPending.set(key, request);
  const cleanup = () => { if (subsystemOptionsPending.get(key) === request) subsystemOptionsPending.delete(key); };
  void request.then(cleanup, cleanup);
  return request;
}

interface CloudChannel { id: string; name: string; code: string }
interface ExtensionProject {
  subsystem_id: string;
  subsystem_ref: { source: 'base'; id: string };
  software_type?: number;
  pro_name: string;
  related_project_name: string;
  park_code: string;
}

export interface LicenseCreateFormProps {
  initialValues?: Record<string, unknown>;
  onSaved?: () => void;
  mobile?: boolean;
}

function restoredFormValues(saved?: Record<string, unknown>): Record<string, unknown> {
  if (!saved) return {};
  const result = { ...saved };
  if (result.erp_pro_name === undefined && saved.contract_pro_name !== undefined)
    result.erp_pro_name = saved.contract_pro_name;
  const apply = saved.apply_type_code ?? saved.apply_type;
  result.apply_type = typeof apply === 'string' && !/^\d+$/.test(apply)
    ? LICENSE_APPLY_TYPE_FALLBACK.find(option => option.name === apply)?.id
    : apply === undefined || apply === null || apply === '' ? undefined : Number(apply);
  const software = saved.software_type_code ?? saved.software_type;
  result.software_type = software === undefined || software === null || software === '' ? undefined : Number(software);
  const range = Array.isArray(saved.time_range) ? saved.time_range
    : saved.time_from && saved.time_to ? [saved.time_from, saved.time_to] : undefined;
  result.time_range = range?.length === 2 && range.every(value => dayjs(String(value)).isValid())
    ? range.map(value => dayjs.isDayjs(value) ? value : dayjs(String(value))) : undefined;
  const reference = saved.subsystem_ref;
  if (reference && typeof reference === 'object' && 'source' in reference && reference.source === 'base' &&
    'id' in reference && typeof reference.id === 'string' && /^rec[a-zA-Z0-9]+$/.test(reference.id))
    result.subsystem_id = reference.id;
  if (saved.applyCode && saved.applyOnlineUrl) result.materials = { applyCode: saved.applyCode, applyOnlineUrl: saved.applyOnlineUrl };
  return result;
}

export default function LicenseCreateForm({ initialValues, onSaved, mobile = false }: LicenseCreateFormProps = {}) {
  const [form] = Form.useForm();
  const restored = useMemo(() => restoredFormValues(initialValues), [initialValues]);
  const [attachmentUploading, setAttachmentUploading] = useState(false);
  const [subsystems, setSubsystems] = useState<BusinessRecord[]>([]);
  const [subsystemLoading, setSubsystemLoading] = useState(false);
  const [subsystemCursor, setSubsystemCursor] = useState<string>();
  const [subsystemSearch, setSubsystemSearch] = useState('');
  const [selectedSubsystem, setSelectedSubsystem] = useState<{ source: 'base'; id: string; [key: string]: unknown }>();
  const [selectedSubsystemRecord, setSelectedSubsystemRecord] = useState<BusinessRecord>();
  const [editingSubsystem, setEditingSubsystem] = useState<BusinessRecord | null>(null);
  const [creatingSubsystem, setCreatingSubsystem] = useState(false);
  const [subsystemDropdownOpen, setSubsystemDropdownOpen] = useState(false);
  const [restoredSubsystemOption, setRestoredSubsystemOption] = useState<{ value: string; label: string }>();
  const subsystemRequest = useRef(0);
  const [extensionOptions, setExtensionOptions] = useState<BusinessRecord[]>([]);
  const [extensionLoading, setExtensionLoading] = useState(false);
  const [extensionError, setExtensionError] = useState('');
  const extensionRequest = useRef(0);
  const [cloudChannels, setCloudChannels] = useState<CloudChannel[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState('');
  const [cloudReady, setCloudReady] = useState(false);
  const [cloudRevision, setCloudRevision] = useState(0);
  const cloudContext = useRef('');
  const [licenseChannels, setLicenseChannels] = useState<CloudChannel[]>([]);
  const [licenseChannelLoading, setLicenseChannelLoading] = useState(false);
  const [licenseChannelError, setLicenseChannelError] = useState('');
  const submissionRequest = useRef<string>(crypto.randomUUID());
  const loadedApplication = useRef<string | undefined>(undefined);
  const [dict, setDict] = useState<LicenseOptionData | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false);
  const [approvalDefinition, setApprovalDefinition] = useState<LicenseApprovalDefinition | null>(null);
  const [approvalFieldsLoading, setApprovalFieldsLoading] = useState(false);
  const [approvalFieldsError, setApprovalFieldsError] = useState('');
  const [approvalFieldsRevision, setApprovalFieldsRevision] = useState(0);
  const [contractLoading, setContractLoading] = useState(false);
  const [contractError, setContractError] = useState('');
  const [contractList, setContractList] = useState<ErpContractOption[]>([]);
  const [contractRevision, setContractRevision] = useState(0);
  const [contractsOpen, setContractsOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [results, setResults] = useState<ErpContractOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [companies, setCompanies] = useState<{ name: string }[]>([]);
  const [companyRevision, setCompanyRevision] = useState(0);
  const [dictError, setDictError] = useState('');
  const subsystemSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (subsystemSearchTimer.current) clearTimeout(subsystemSearchTimer.current); }, []);
  const apply: number = Form.useWatch('apply_type', form) ?? Number(restored.apply_type ?? 0);
  const software: number | undefined = Form.useWatch('software_type', form);
  const expiry = Form.useWatch('expire_time', form);
  const brand = Form.useWatch('equipment_brand', form);
  const registration = Form.useWatch('resign_type', form);
  const environment = Form.useWatch('develop_environment', form);
  const checkFunc: string[] = Form.useWatch('check_func', form) ?? [];
  const devEnvTest = apply === 3 && environment === '测试环境';
  const show = licenseVisibility(apply, software, expiry, brand, devEnvTest);
  const parkCode = Form.useWatch('park_code', form);
  const contractCode = Form.useWatch('contract_code', form);
  const seller = Form.useWatch('seller_user', form);
  const orderRows = Form.useWatch('erp_order_list', form);
  const erpAvailable = apply === 2 && licenseErpAvailable(Number(software), checkFunc);
  const intercom = erpAvailable && Array.isArray(orderRows) && orderRows.some(row => String(row?.material_name).includes('移动云对讲'));
  const cloudRequired = apply === 2 && needsCloudChannels(Number(software), parkCode, checkFunc);
  const requiresFile = apply === 2 && checkFunc.some(name => ['非艾支付渠道申请','支付渠道调整申请'].includes(name));
  const approvalSoftwareOptions = approvalDefinition?.fields.find(field => field.name === '软件类型')
    ?.options.map(option => normalizeLicenseSoftwareName(option.text)) ?? [];
  const softwareOptions = (dict?.software_type ?? []).filter(item => approvalSoftwareOptions.includes(normalizeLicenseSoftwareName(item.name)))
    .map(item => ({ label: item.name, value: item.id }));
  const extensions = Form.useWatch('extension_projects', { form, preserve: true }) as ExtensionProject[] | undefined;
  const selectedCloudIds = Form.useWatch('cloud_channel_ids', form) as string[] | undefined;
  useEffect(() => {
    if (approvalDefinition && dict && software !== undefined && !softwareOptions.some(item => item.value === software)) {
      form.setFieldValue('software_type', undefined);
      setError('当前申请类型不支持原软件，请重新选择可用的软件类型');
    }
  }, [approvalDefinition, dict, software, form]);
  useEffect(() => {
    let cancelled = false;
    const context = `${selectedSubsystem?.id ?? ''}:${software ?? ''}`;
    if (cloudContext.current && cloudContext.current !== context) form.setFieldValue('cloud_channel_ids', []);
    cloudContext.current = selectedSubsystem?.id ? context : '';
    setCloudChannels([]);
    setCloudReady(false);
    setCloudError('');
    if (!cloudRequired || !selectedSubsystem?.id) {
      setCloudLoading(false);
      return;
    }
    setCloudLoading(true);
    http.get<{ channels: CloudChannel[] }>('/api/delivery-migrated/software-licenses/cloud-channels', {
      params: { subsystem_id: selectedSubsystem.id, software_type: software },
    }).then(response => {
      if (cancelled) return;
      if (!Array.isArray(response.data.channels)) throw new Error('云通道目录数据不完整');
      setCloudChannels(response.data.channels);
      setCloudReady(true);
    }).catch(failure => {
      if (!cancelled) setCloudError(getErrorMessage(failure, '云通道读取失败，请重试'));
    }).finally(() => { if (!cancelled) setCloudLoading(false); });
    return () => { cancelled = true; };
  }, [cloudRequired, selectedSubsystem?.id, software, cloudRevision, form]);

  useEffect(() => {
    let cancelled = false;
    setLicenseChannels([]);
    setLicenseChannelError('');
    if ((!show.channels && !intercom) || !selectedSubsystem?.id) {
      setLicenseChannelLoading(false);
      return;
    }
    setLicenseChannelLoading(true);
    http.get<{ channels: CloudChannel[] }>('/api/delivery-migrated/software-licenses/channels', {
      params: { subsystem_id: selectedSubsystem.id, software_type: software },
    }).then(response => {
      if (cancelled) return;
      if (!Array.isArray(response.data.channels)) throw new Error('申请通道目录数据不完整');
      setLicenseChannels(response.data.channels);
    }).catch(failure => {
      if (!cancelled) setLicenseChannelError(getErrorMessage(failure, '申请通道读取失败，请重试'));
    }).finally(() => { if (!cancelled) setLicenseChannelLoading(false); });
    return () => { cancelled = true; };
  }, [show.channels, intercom, selectedSubsystem?.id, software, cloudRevision]);

  useEffect(() => {
    form.resetFields();
    form.setFieldsValue(restored);
    const id = initialValues?.id === undefined ? undefined : String(initialValues.id);
    if (loadedApplication.current !== id) submissionRequest.current = crypto.randomUUID();
    loadedApplication.current = id;
    const reference = restored.subsystem_ref;
    if (reference && typeof reference === 'object' && 'source' in reference && reference.source === 'base' &&
      'id' in reference && typeof reference.id === 'string' && /^rec[a-zA-Z0-9]+$/.test(reference.id)) {
      setSelectedSubsystem(reference as { source: 'base'; id: string; [key: string]: unknown });
      setRestoredSubsystemOption({
        value: reference.id,
        label: String(restored.pro_name ?? restored.project_name ?? '').trim() || '原申请所选子系统',
      });
    } else {
      setSelectedSubsystem(undefined);
      setRestoredSubsystemOption(undefined);
    }
    setSelectedSubsystemRecord(undefined);
    setError('');
  }, [form, restored, initialValues?.id]);

  useEffect(() => {
    if (!selectedSubsystem || devEnvTest) { setContractLoading(false); return; }
    let cancelled = false;
    setContractLoading(true);
    setContractError('');
    http.get<SourceContext>(api + 'subsystem-context', { params: { subsystem_id: selectedSubsystem.id } }).then(({ data }) => {
      if (cancelled) return;
      setContractList(data.contracts);
      form.setFieldsValue({ seller_user: data.seller_user, park_code: data.park_code, pro_name: data.pro_name,
        related_project_id: data.related_project_id, related_project_name: data.related_project_name || form.getFieldValue('related_project_name'),
        service_company: form.getFieldValue('service_company') || data.service_company || undefined });
      if (data.current && !form.getFieldValue('contract_code')) chooseContract(data.current);
    }).catch(e => { if (!cancelled) setContractError(getErrorMessage(e, '合同读取失败，请重试')); })
      .finally(() => { if (!cancelled) setContractLoading(false); });
    return () => { cancelled = true; };
  }, [selectedSubsystem, contractRevision, devEnvTest, form]);
  useEffect(() => {
    let cancelled = false;
    http.get<{ items: { name: string }[] }>(api + 'service-companies').then(({ data }) => {
      if (!cancelled) setCompanies(data.items);
    }).catch(() => { if (!cancelled) setCompanies([]); });
    return () => { cancelled = true; };
  }, [companyRevision]);
  useEffect(() => {
    let cancelled = false;
    setSearchError('');
    if (!contractsOpen || !keyword.trim()) { setResults(contractList); setSearching(false); return; }
    setSearching(true);
    setResults([]);
    const timer = setTimeout(() => {
      http.get<{ items: ErpContractOption[] }>('/api/delivery-migrated/delivery/erp-contracts', {
        params: { keyword: keyword.trim(), page: 1, pageSize: 50 },
      }).then(({ data }) => { if (!cancelled) setResults(data.items); })
        .catch(e => { if (!cancelled) setSearchError(getErrorMessage(e, '合同查询失败，请重新搜索')); })
        .finally(() => { if (!cancelled) setSearching(false); });
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [keyword, contractsOpen, contractList]);
  useEffect(() => {
    let cancelled = false;
    setApprovalDefinition(null);
    setApprovalFieldsLoading(true);
    setApprovalFieldsError('');
    http.get<LicenseApprovalDefinition>('/api/delivery-migrated/software-licenses/approval-fields', { params: { apply_type: apply } })
      .then(response => {
        if (!Array.isArray(response.data.fields)) throw new Error('审批资料读取不完整，请重试');
        if (!cancelled) setApprovalDefinition(response.data);
      })
      .catch(failure => {
        if (cancelled) return;
        const fallback = (failure as { response?: { data?: { message?: string } } })?.response?.data?.message;
        setApprovalFieldsError(getErrorMessage(failure, fallback || '审批资料读取失败，请重试'));
      })
      .finally(() => { if (!cancelled) setApprovalFieldsLoading(false); });
    return () => { cancelled = true; };
  }, [apply, approvalFieldsRevision]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setDictError(''); setDict(null);
    setError('');
    http
      .post<{ data: LicenseOptionData }>('/api/delivery-migrated/software-licenses/options', {
        apply_type: apply, dictionaryOnly: true,
      })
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
        if (!cancelled) setDictError('申请选项加载失败，请重新读取');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apply, form, approvalFieldsRevision]);
  function changeApplyType(val: number) {
    if (val === apply || loading) return;
    if (devEnvTest) resetSource();
    form.setFieldsValue({ apply_type: val, develop_environment: undefined, pro_user: undefined,
      time_range: undefined, time_from: undefined, time_to: undefined, valid_days: undefined, expire_time: undefined,
      check_func: [], extension_projects: [], cloud_channel_ids: [], channel_result: [], erp_order_list: [], materials: undefined });
    setError('');
  }
  function resetSource() {
    setContractError('');
    setSelectedSubsystem(undefined);
    setSelectedSubsystemRecord(undefined);
    setRestoredSubsystemOption(undefined);
    setContractList([]);
    form.setFieldsValue({
      mac_addr: undefined, pro_sno: undefined, pro_serial: undefined, mpgsType: undefined, cloudAccesstype: undefined,
      service_company: undefined, extension_projects: [], erp_order_list: [], materials: undefined,
      related_project_id: undefined,
      related_project_name: undefined,
      subsystem_id: undefined,
      pro_name: undefined,
      software_system: undefined,
      software_type: undefined,
      seller_user: undefined,
      contract_code: undefined,
      contract_pro_name: undefined,
      erp_pro_name: undefined,
      contract_customer: undefined,
      contract_seller: undefined,
      park_code: undefined,
      pro_user: undefined,
      cloud_channel_ids: [],
      channel_result: [],
    });
  }

  async function searchExtensions(search: string) {
    const request = ++extensionRequest.current;
    setExtensionLoading(true);
    setExtensionError('');
    try {
      const response = await http.get<ProjectResourceResult>('/api/delivery-migrated/software-licenses/subsystems', {
        params: { search, pageSize: 50 },
      });
      if (request === extensionRequest.current) setExtensionOptions(response.data.items);
    } catch (failure) {
      if (request === extensionRequest.current) setExtensionError(getErrorMessage(failure, '延期子系统目录读取失败，请重试搜索'));
    } finally {
      if (request === extensionRequest.current) setExtensionLoading(false);
    }
  }

  function chooseExtensions(ids: string[]) {
    const saved = Array.isArray(extensions) ? extensions : [];
    const rows: ExtensionProject[] = [];
    for (const id of ids) {
      if (id === selectedSubsystem?.id) { setExtensionError('其他延期子系统不能重复选择当前主子系统'); return; }
      const item = extensionOptions.find(record => record.id === id);
      if (!item) {
        const retained = saved.find(row => row.subsystem_id === id && row.subsystem_ref?.source === 'base');
        if (retained) rows.push(retained);
        else { setExtensionError('请选择正式目录返回的子系统'); return; }
        continue;
      }
      const parkCode = String(item.values['业务系统parkcode'] ?? '').trim();
      const softwareType = dict?.software_type.find(option => normalizeLicenseSoftwareName(option.name) ===
        normalizeLicenseSoftwareName(String(item.values['软件类型'] ?? '')));
      if (!parkCode || !softwareType) { setExtensionError('所选延期子系统缺少业务车场编码或软件类型映射，请先维护正式档案'); return; }
      rows.push({ subsystem_id: id, subsystem_ref: { source: 'base', id }, software_type: softwareType.id,
        pro_name: item.name, related_project_name: (item.labels['所属项目'] ?? []).join('、'), park_code: parkCode });
    }
    form.setFieldValue('extension_projects', rows);
    setExtensionError('');
  }

  async function searchSubsystems(search: string, cursor?: string) {
    const request = ++subsystemRequest.current;
    setSubsystemLoading(true);
    try {
      const result = await loadSubsystemOptions('', search, cursor);
      if (request !== subsystemRequest.current) return;
      setSubsystems(previous => cursor ? [...previous, ...result.items] : result.items);
      setSubsystemCursor(result.nextCursor);
    } catch (failure) {
      if (request === subsystemRequest.current) setError(getErrorMessage(failure, '子系统读取失败，请重试'));
    } finally {
      if (request === subsystemRequest.current) setSubsystemLoading(false);
    }
  }

  function applySubsystemRecord(record: BusinessRecord) {
    const item = normalizeSubsystemRecordCounts(record);
    const softwareName = normalizeLicenseSoftwareName(String(item.values['软件类型'] ?? ''));
    const type = softwareOptions.find(option => normalizeLicenseSoftwareName(option.label) === softwareName);
    resetSource();
    setSelectedSubsystem({ source: 'base', id: item.id });
    setSelectedSubsystemRecord(item);
    form.setFieldsValue({ subsystem_id: item.id, pro_name: item.name,
      related_project_name: (item.labels['所属项目'] ?? []).join('、'),
      park_code: String(item.values['业务系统parkcode'] ?? ''), software_type: type?.value });
    setError(type ? '' : '档案软件未匹配当前申请选项，请核对后选择');
  }
  function chooseSubsystem(id: string) {
    const item = subsystems.find(record => record.id === id);
    if (item) applySubsystemRecord(item);
  }
  function changeSoftwareType() {
    form.setFieldsValue({ channel_result: [], extension_projects: [], erp_order_list: [], cloud_channel_ids: [],
      mac_addr: undefined, mpgsType: undefined, cloudAccesstype: undefined, materials: undefined });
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

  function chooseContract(item: ErpContractOption) {
    if (erpContractStatusRejectMessage(item.approvalStatus)) return;
    if (item.docNo !== form.getFieldValue('contract_code')) form.setFieldValue('erp_order_list', []);
    setContractsOpen(false);
    const salesName = String(item.salesName ?? item.owner ?? '').trim();
    form.setFieldsValue({
      contract_code: item.docNo,
      contract_pro_name: item.title,
      erp_pro_name: item.title,
      contract_customer: item.customerName ?? '',
      contract_seller: salesName,
    });
  }

  async function submit() {
    if (!approvalDefinition || approvalFieldsLoading || approvalFieldsError) {
      setError(approvalFieldsError || '请先读取当前审批资料后再提交');
      return;
    }
    let v: Record<string, unknown>;
    try {
      v = await form.validateFields();
      if (show.extensionProjects && registration === 1) v.extension_projects = extensions ?? [];
      if (!softwareOptions.some(option => option.value === v.software_type)) { setError('请重新选择软件类型'); return; }
      if (v.materials) Object.assign(v, v.materials as OpenMaterials);
      delete v.materials;
      if (Array.isArray(v.time_range)) v.time_range = v.time_range.map(date => dayjs(date).format('YYYY-MM-DD'));
      if (restored.source_ticket_id) v.source_ticket_id = restored.source_ticket_id;
    } catch {
      setError('请补齐表单中的必填项后再提交');
      return;
    }
    if (apply === 2 && (!Array.isArray(v.check_func) || v.check_func.some(name => !functionNames.includes(name)))) {
      setError('原功能不在当前可选范围，请重新选择申请功能');
      return;
    }
    const msg = licenseSubmissionError(v);
    if (msg) {
      setError(msg);
      return;
    }
    if (show.extensionProjects && registration === 1 && v.extension_projects !== undefined &&
      (!Array.isArray(v.extension_projects) || v.extension_projects.some(row =>
        !row || row.subsystem_ref?.source !== 'base' || row.subsystem_id !== row.subsystem_ref.id ||
        row.subsystem_id === selectedSubsystem?.id) ||
        new Set(v.extension_projects.map(row => row.subsystem_id)).size !== v.extension_projects.length)) {
      setError('其他延期子系统必须重新从正式目录选择，不能手填、重复或包含主子系统');
      return;
    }
    if (cloudRequired && (!cloudReady || cloudLoading || cloudError ||
      !selectedCloudIds?.length || selectedCloudIds.some(id => !cloudChannels.some(channel => channel.id === id)))) {
      setError(cloudError || '请读取真实云通道目录并重新选择有效通道');
      return;
    }
    setError('');
    // 9527：常规授权+智泊云 → 确认弹窗（继续申请必须备注原因）
    if (apply === 0 && software === 3) {
      Modal.confirm({
        title: '提示',
        content:
          '温馨提醒：根据2023年7月28日《关于智汇云新车场上线的通知》，从2023年8月1日开始，云车场新项目默认上线智汇云，如有特定功能场景需求申请智泊云请备注具体原因，经我司专业技术判定后决定是否发放智泊云激活码。',
        cancelText: '返回修改',
        okText: '继续申请智泊云',
        onOk: () => {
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
      const trustedFields = new Set((approvalDefinition?.fields ?? [])
        .filter(field => ['项目信息及车场编码', '云车场通道明细'].includes(field.name)).map(field => field.id));
      const safeValues = { ...v };
      for (const alias of ['approval_channel_rows', 'channel_rows', 'approval_extension_projects']) delete safeValues[alias];
      const payload = {
        ...safeValues, id: initialValues?.id, subsystem_ref: devEnvTest ? undefined : selectedSubsystem, request_id: submissionRequest.current,
        extension_projects: apply === 0 && registration === 1 && software === 7 ? (v.extension_projects ?? []) : [],
        cloud_channel_ids: cloudRequired ? v.cloud_channel_ids : [],
        approval_fields: Object.fromEntries(Object.entries(licenseApprovalSubmissionFields(approvalDefinition?.fields ?? [], v))
          .filter(([id]) => !trustedFields.has(id))),
      };
      const preflight = await http.post<{ missing: string[]; errors: string[] }>(
        '/api/delivery-migrated/software-licenses/approval-preflight', payload,
      );
      if (preflight.data.missing.length || preflight.data.errors.length) {
        const missingLabel = (name: string) => name === '项目信息及车场编码'
          ? '项目信息及车场编码（关联项目、子系统、业务系统ParkCode）' : name;
        setError([
          ...preflight.data.missing.map(name => `请补充${missingLabel(name)}`),
          ...preflight.data.errors,
        ].join('、'));
        return;
      }
      const r = await http.post<{ data?: { license_code?: string; reused?: boolean } }>(
        '/api/delivery-migrated/software-licenses/submit',
        payload,
      );
      Modal.success({
        title: r.data.data?.reused ? '申请已保存' : '提交成功',
        content: r.data.data?.reused
          ? `申请编号 ${r.data.data.license_code ?? ''}，已复用原申请，请在列表查看当前办理进度`
          : r.data.data?.license_code
          ? `申请编号 ${r.data.data.license_code}，飞书审批已发起，请在飞书待办中查看进度`
          : '飞书审批已发起，请在飞书待办中查看进度',
      });
      form.resetFields();
      resetSource();
      submissionRequest.current = crypto.randomUUID();
      onSaved?.();
    } catch (e) {
      const message = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(getErrorMessage(e, message || '提交失败，请稍后重试'));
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

  const applyTypeOptions = (dict?.apply_type ?? []).slice(0, 4).map((label, value) => ({ label, value }));
  const editableSubsystem = selectedSubsystemRecord ?? subsystems.find(item => item.id === selectedSubsystem?.id);
  const regTypeOptions = (dict?.resign_type ?? []).map((label, value) => ({ label, value }));
  const functionNames = approvalDefinition?.fields.find(field => field.name === '申请功能')?.options.map(item => item.text) ?? [];
  const funcOptions = functionNames.map(value => ({ label: value, value,
    disabled: checkFunc.length > 0 && !checkFunc.includes(value) && (checkFunc.some(exclusiveFunction) || exclusiveFunction(value)) }));

  return (
    <Form form={form} layout="vertical" className={mobile ? 'license-create-mobile' : undefined} initialValues={{ ...restored, apply_type: restored.apply_type ?? 0 }} preserve={false}>
      {error && <Alert type="warning" message={error} className="mb-4" closable onClose={() => setError('')} />}
      {dictError && <Alert type="error" message={dictError} action={<Button onClick={() => setApprovalFieldsRevision(r => r + 1)}>重试</Button>} />}
      {['contract_customer', 'contract_seller', 'contract_pro_name', 'related_project_id', 'time_from', 'time_to'].map(name => (
        <Form.Item key={name} name={name} hidden><Input /></Form.Item>
      ))}
      <Form.Item name="apply_type" hidden><Input /></Form.Item>
      {mobile ? (
        <fieldset className="mb-4">
          <legend className="mb-2 text-sm font-medium">申请类型</legend>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="申请类型">
            {applyTypeOptions.map(option => {
              const active = Number(apply ?? 0) === Number(option.value);
              return <button key={option.value} type="button" role="radio" aria-checked={active}
                className={`min-h-11 rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors ${active ? 'border-primary bg-primary/5 text-primary' : 'border-border bg-background text-foreground'}`}
                onClick={() => changeApplyType(Number(option.value))}>
                {option.label}
              </button>;
            })}
          </div>
        </fieldset>
      ) : <Tabs
        className="license-apply-tabs"
        activeKey={String(apply ?? 0)}
        onChange={key => changeApplyType(Number(key))}
        items={applyTypeOptions.map(option => ({ key: String(option.value), label: option.label }))}
      />}
      <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
        {show.devEnv && <Form.Item name="develop_environment" label="开发环境" required
          rules={[{ required: true, message: '请选择开发环境' }]}>
          <Select options={LICENSE_DEV_ENV_OPTIONS} loading={loading} placeholder="请选择"
            onChange={value => { if (value === '测试环境' || devEnvTest) resetSource(); }} />
        </Form.Item>}
        {!devEnvTest && <div className={`flex items-end gap-2${mobile ? ' license-subsystem-row' : ''}`}>
          <Form.Item name="subsystem_id" label="子系统名称" required className="mb-5 min-w-0 flex-1" rules={[{ required: true, message: '请选择子系统' }]}>
            <Select showSearch filterOption={false} loading={subsystemLoading} allowClear onClear={resetSource} disabled={loading}
              open={subsystemDropdownOpen}
              onDropdownVisibleChange={open => {
                setSubsystemDropdownOpen(open);
                if (open && !subsystems.length) void searchSubsystems('');
              }}
              placeholder="输入关键词并选择正式子系统"
              onSearch={search => {
                if (search && selectedSubsystem) resetSource();
                setSubsystemSearch(search);
                if (subsystemSearchTimer.current) clearTimeout(subsystemSearchTimer.current);
                subsystemSearchTimer.current = setTimeout(() => void searchSubsystems(search), 300);
              }}
              onSelect={chooseSubsystem}
              onPopupScroll={event => {
                const element = event.currentTarget;
                if (subsystemCursor && !subsystemLoading && element.scrollTop + element.clientHeight >= element.scrollHeight - 12)
                  void searchSubsystems(subsystemSearch, subsystemCursor);
              }}
              dropdownRender={menu => (
                <div className="flex flex-col">
                  {menu}
                  {<div className="sticky bottom-0 z-10 border-t bg-background p-1.5">
                    <Button block disabled={loading} className="h-9 justify-center gap-1"
                      onMouseDown={event => event.preventDefault()}
                      onClick={() => { setSubsystemDropdownOpen(false); setCreatingSubsystem(true); }}>
                      <Plus size={14} />新增子系统
                    </Button>
                  </div>}
                </div>
              )}
              options={[
                ...(restoredSubsystemOption && !subsystems.some(item => item.id === restoredSubsystemOption.value)
                  ? [restoredSubsystemOption] : []),
                ...(selectedSubsystemRecord && !subsystems.some(item => item.id === selectedSubsystemRecord.id)
                ? [selectedSubsystemRecord, ...subsystems] : subsystems).map(item => ({
                value: item.id, label: subsystemRecordOptionLabel(item),
              }))]} />
          </Form.Item>
          <Button className="mb-5 shrink-0" disabled={loading || !editableSubsystem}
            onClick={() => { if (editableSubsystem) setEditingSubsystem(editableSubsystem); }}>
            <Pencil size={14} />编辑子系统
          </Button>
        </div>}
        {!devEnvTest && <Form.Item name="pro_name" hidden><Input /></Form.Item>}
        {show.proNameTestEnv && input('pro_name', '子系统名称', false, true)}
        {show.relatedProject && <Form.Item name="related_project_name" label="关联项目"><Input readOnly placeholder={selectedSubsystem ? '未关联项目' : '随子系统带出'} /></Form.Item>}
        <Form.Item name="software_type" label="软件类型" rules={[{ required: true, message: '请选择软件类型' }]}>
          <Select options={softwareOptions} disabled={!devEnvTest && !selectedSubsystem} loading={loading || approvalFieldsLoading}
            placeholder="请选择或核对软件类型" onChange={changeSoftwareType} />
        </Form.Item>
        {show.mpgs && select('mpgsType', 'MPGS类型', LICENSE_MPGS_OPTIONS)}
        {show.cloud && select('cloudAccesstype', '云门禁类型', LICENSE_CLOUD_OPTIONS)}
        {show.seller && <Form.Item name="seller_user" label="销售负责人" rules={[{ required: true, message: '请先补齐合同销售负责人' }]}
          extra={selectedSubsystem && !contractLoading && !seller ? '请在关联项目的合同资料中补齐销售负责人后重试' : null}>
          <Input readOnly placeholder={contractLoading ? '正在读取合同资料' : '随子系统合同带出'} />
        </Form.Item>}
        {show.sellerTestEnv && input('seller_user', '销售负责人')}
        {apply !== 3 && <Form.Item name="service_company" label="服务单位" rules={[{ required: true, whitespace: true, message: '请选择或填写服务单位' }]}
          extra={!companies.length && <span>暂无目录，可填真实全称 <Button type="link" size="small" onClick={() => setCompanyRevision(r => r + 1)}>重读目录</Button></span>}>
          <AutoComplete options={companies.map(company => ({ value: company.name }))} placeholder="选择或输入服务单位全称"
            filterOption={(query, option) => String(option?.value).includes(query)} />
        </Form.Item>}
        <Form.Item name="park_code" label="车场编码"><Input readOnly placeholder="无" /></Form.Item>
        {show.contractCode && <div>
          <div className="flex items-end gap-2">
            <Form.Item name="contract_code" label="合同编号" className="min-w-0 flex-1 mb-5" rules={[{ required: true, message: '请选择销售合同' }]}>
              <Input readOnly placeholder={contractLoading ? '正在读取合同' : '请选择合同'} />
            </Form.Item>
            <Button className="mb-5" disabled={!selectedSubsystem || contractLoading} onClick={() => { setKeyword(''); setContractsOpen(true); }}>选择合同</Button>
          </div>
          {(contractError || (selectedSubsystem && !seller && !contractLoading)) && <Alert type="warning" message={contractError || '档案中未找到销售负责人'}
            action={<Button size="small" onClick={() => setContractRevision(r => r + 1)}>重试</Button>} />}
        </div>}
        {show.erpProName && input('erp_pro_name', 'ERP项目名', true)}
        {show.coopMode && select('project_cooperation_mode', '项目合作模式', LICENSE_COOP_MODE_OPTIONS)}
        {show.registration && select('resign_type', '注册类型', regTypeOptions, apply === 0)}
        {show.specialRegistration && (
          <Form.Item label="注册类型" required>
            <Input value="特殊注册" disabled />
          </Form.Item>
        )}
        {show.extensionProjects && registration === 1 && <div>
          <Form.Item label="其他申请延期子系统">
            <Select mode="multiple" loading={extensionLoading} showSearch filterOption={false} placeholder="按名称搜索，可多选"
              value={(extensions ?? []).map(row => row.subsystem_id)} onChange={chooseExtensions}
              onOpenChange={open => { if (open) void searchExtensions(''); }} onSearch={searchExtensions}
              options={[...(extensions ?? []).map(row => ({ label: row.pro_name + ' · ' + row.park_code, value: row.subsystem_id })),
                ...extensionOptions.filter(item => item.id !== selectedSubsystem?.id && !extensions?.some(row => row.subsystem_id === item.id))
                  .map(item => ({ value: item.id, label: item.name + ' · ' + (item.values['业务系统parkcode'] || '缺车场编码'), disabled: !item.values['业务系统parkcode'] }))]} />
          </Form.Item>
          {extensionError && <Alert type="warning" message={extensionError} />}
        </div>}
        {show.brand && <Form.Item name="equipment_brand" label="设备品牌" required><Select allowClear options={LICENSE_BRAND_OPTIONS} placeholder="请选择" /></Form.Item>}
        {show.otherBrand && <Form.Item name="equipment_brand_other" label="设备其他品牌" required><Input /></Form.Item>}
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
        {show.mac && <Form.Item name="mac_addr" label="MAC地址" required
          rules={[{ required: software === 0 || software === 1, message: '请输入MAC地址' }]}><Input placeholder="00:11:22:33:44:55" /></Form.Item>}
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
            <Form.Item
              name="check_func"
              label="申请功能"
              rules={[{ required: true, message: '请选择申请功能' }]}>
              <Select mode="multiple" options={funcOptions} placeholder="请选择" onChange={() => form.setFieldsValue({ cloud_channel_ids: [], erp_order_list: [] })} />
            </Form.Item>
            {(checkFunc.includes('非艾支付渠道申请') || checkFunc.includes('非艾支付进件入口申请')) && (
              <Form.Item
                name="channel_apply_reason"
                label="非艾支付渠道申请/进件入口申请原因"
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
                  options={LICENSE_CHANNEL_ADJUST_REASONS}
                  placeholder="请选择"
                />
              </Form.Item>
            )}
            {(checkFunc.includes('非艾支付支付服务') || checkFunc.includes('【付费】支付服务')) && (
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
        {cloudRequired && <div>
          <Form.Item name="cloud_channel_ids" label="云车场通道明细"
            rules={[{ required: true, message: '请选择正式云通道' }]}>
            <Select mode="multiple" loading={cloudLoading} disabled={!cloudReady || cloudLoading}
              options={cloudChannels.map(channel => ({
                value: channel.id, label: [channel.name, channel.code, channel.id].filter(Boolean).join(' · '),
              }))} placeholder="请选择真实云通道" />
          </Form.Item>
          {(cloudError) && <Alert type="warning" message={cloudError} />}
          {selectedCloudIds?.some(id => !cloudChannels.some(channel => channel.id === id)) && cloudReady &&
            <Alert type="warning" message="原申请存在已失效通道，请移除后重新选择" />}
          <Button size="small" loading={cloudLoading} onClick={() => setCloudRevision(value => value + 1)}>重新读取云通道</Button>
        </div>}
        {erpAvailable && <Form.Item name="erp_order_list" label="ERP订单明细">
          <ErpOrders key={[contractCode, selectedSubsystem?.id, checkFunc.join()].join('-')} channels={licenseChannels}
            disabled={!contractCode || !parkCode} request={{ contract_code: contractCode, check_func: checkFunc, software_type: software,
              subsystem_ref: selectedSubsystem, subsystem_id: selectedSubsystem?.id }} />
        </Form.Item>}
        {(show.channels || intercom) && <div className="sm:col-span-2">
          {licenseChannelError && <Alert type="warning" message={licenseChannelError}
            action={<Button type="link" size="small" onClick={() => setCloudRevision(value => value + 1)}>重试</Button>} />}
          {licenseChannelLoading && <p className="text-sm text-muted-foreground">正在读取项目通道</p>}
          {!licenseChannelLoading && !licenseChannelError && !licenseChannels.length &&
            <Alert type="warning" message="当前正式车场暂无可申请通道，请先在源系统维护通道" />}
          {show.channels && <Form.Item name="channel_result" label="申请通道" required extra={software === 11 ? 'TCP 可不选通道' : '请选择通道并逐条填写 MAC 地址'}>
            <ApplicationChannels options={licenseChannels} />
          </Form.Item>}
        </div>}
        {apply === 3 && <Form.Item name="materials" label="开放平台申请资料" rules={[{ required: true, message: '请先获取申请资料' }]}>
          <ApplicationLink key={environment + '-' + software + '-' + selectedSubsystem?.id} />
        </Form.Item>}
        <Form.Item name="remark" label="备注" required={(apply === 0 && software === 3)}>
          <Input.TextArea maxLength={200} showCount placeholder="200字以内" />
        </Form.Item>
        {show.file && (
          <Form.Item
            name="file_list"
            label="申请文件"
            rules={requiresFile ? [{ required: true, message: '请上传申请文件' }] : []}
          >
            <LicenseFileUpload disabled={loading} onUploadingChange={setAttachmentUploading} />
          </Form.Item>
        )}
      </div>
      <LicenseApprovalFields form={form} definition={approvalDefinition} loading={approvalFieldsLoading}
        error={approvalFieldsError} retry={() => setApprovalFieldsRevision(value => value + 1)} disabled={loading} />
      <Button type="primary" block={mobile} loading={loading} disabled={!dict || contractLoading || attachmentUploading || approvalFieldsLoading || cloudLoading} onClick={submit}>
        提交申请（将自动发起飞书审批）
      </Button>
      <Modal title="选择合同" open={contractsOpen} onCancel={() => setContractsOpen(false)} footer={null}>
        <Input.Search placeholder="搜索ERP合同编号、项目名" allowClear value={keyword} onChange={e => setKeyword(e.target.value)} loading={searching} />
        <div className="max-h-80 space-y-2 overflow-auto py-3">
          {searchError || (!searching && !results.length ? '暂无匹配合同，请输入合同编号或项目名查询' : null)}
          {results.map(item => <Button block key={item.docNo} disabled={!!erpContractStatusRejectMessage(item.approvalStatus)}
            onClick={() => chooseContract(item)} className="h-auto whitespace-normal py-2">
            {item.docNo} · {item.title} · {erpContractStatusLabel(item.approvalStatus)}
          </Button>)}
        </div>
      </Modal>
      {creatingSubsystem && <SubsystemCreateDialog
        open
        onOpenChange={open => { if (!open) setCreatingSubsystem(false); }}
        onCreated={result => {
          const record = normalizeSubsystemRecordCounts(result.record);
          subsystemOptionsCache.clear();
          setSubsystems(previous => [record, ...previous.filter(item => item.id !== record.id)]);
          applySubsystemRecord(record);
        }}
      />}
      {editingSubsystem && <SubsystemCreateDialog
        key={editingSubsystem.id}
        open
        record={editingSubsystem}
        onOpenChange={open => { if (!open) setEditingSubsystem(null); }}
        onSaved={record => {
          setEditingSubsystem(null);
          if (!record) return;
          const normalized = normalizeSubsystemRecordCounts(record);
          subsystemOptionsCache.clear();
          setSubsystems(previous => previous.map(item => item.id === normalized.id ? normalized : item));
          applySubsystemRecord(normalized);
        }}
      />}
    </Form>
  );
}
