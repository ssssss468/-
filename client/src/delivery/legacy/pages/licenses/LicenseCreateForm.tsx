import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Form, Input, Select, Button, DatePicker, Modal, Skeleton, Checkbox, message, Tabs } from 'antd';
import dayjs from 'dayjs';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { erpContractStatusLabel, erpContractStatusRejectMessage } from '@shared/delivery-source/erp-contract-status';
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
  LICENSE_CHANNEL_ADJUST_REASONS,
  normalizeLicenseSoftwareName,
  licenseVisibility,
} from '@shared/delivery-source/license.interface';
import { licenseSubmissionError } from '@shared/delivery-source/license-validation';
import LicenseFileUpload from './LicenseFileUpload';
import LicenseApprovalFields from './LicenseApprovalFields';
import {
  licenseApprovalSubmissionFields,
  licenseApprovalMappedValues,
  licenseApprovalFieldVisible,
  type LicenseApprovalDefinition,
} from '@shared/delivery-source/license-approval-fields';
import type { BusinessRecord, ProjectResourceResult } from '@shared/api.interface';
import type { Project } from '@shared/delivery-source/api.interface';
import { normalizeSubsystemRecordCounts, subsystemRecordOptionLabel } from '@shared/subsystem-display';
import { SOFTWARE_SYSTEM_OPTIONS, SOFTWARE_TYPES_BY_SYSTEM, type SoftwareSystem } from '@shared/subsystem-management';
import { Plus, Pencil } from 'lucide-react';
import ProjectFormDialog from '@client/src/delivery/legacy/pages/projects/ProjectFormDialog';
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

const contractOptionsPending = new Map<string, Promise<ErpContractOption[]>>();
function loadContractOptions(projectId: string, force = false): Promise<ErpContractOption[]> {
  const key = projectId.trim();
  if (!force) {
    const pending = contractOptionsPending.get(key);
    if (pending) return pending;
  }
  const request = http.get<{ items: ErpContractOption[] }>('/api/delivery-migrated/delivery/erp-contracts', {
    params: { projectId: key, page: 1, pageSize: 50 },
  }).then(response => response.data.items ?? []);
  contractOptionsPending.set(key, request);
  const cleanup = () => {
    if (contractOptionsPending.get(key) === request) contractOptionsPending.delete(key);
  };
  void request.then(cleanup, cleanup);
  return request;
}

const DROPDOWN_CACHE_MS = 60_000;
interface ProjectOptionsPage { items: Project[]; total: number }
interface SubsystemOptionsPage { items: BusinessRecord[]; nextCursor?: string }
const projectOptionsCache = new Map<string, { expires: number; value: ProjectOptionsPage }>();
const projectOptionsPending = new Map<string, Promise<ProjectOptionsPage>>();
const subsystemOptionsCache = new Map<string, { expires: number; value: SubsystemOptionsPage }>();
const subsystemOptionsPending = new Map<string, Promise<SubsystemOptionsPage>>();
function clearProjectOptionsCache() {
  projectOptionsCache.clear();
}
function clearSubsystemOptionsCache(projectId: string) {
  for (const key of [...subsystemOptionsCache.keys()]) {
    if (key.startsWith(projectId + '|')) subsystemOptionsCache.delete(key);
  }
}
function loadProjectOptions(search: string, page: number): Promise<ProjectOptionsPage> {
  const keyword = search.trim().slice(0, 100);
  const key = [keyword, page].join('|');
  const cached = projectOptionsCache.get(key);
  if (cached && cached.expires > Date.now()) return Promise.resolve(cached.value);
  const pending = projectOptionsPending.get(key);
  if (pending) return pending;
  const request = http.get<{ items: Project[]; total: number }>('/api/delivery-migrated/projects', {
    params: { keyword: keyword || undefined, page, pageSize: 50 },
  }).then(response => {
    const items = Array.isArray(response.data.items) ? response.data.items : [];
    const value = { items, total: Number(response.data.total ?? items.length) };
    if (projectOptionsCache.size >= 100) projectOptionsCache.clear();
    projectOptionsCache.set(key, { expires: Date.now() + DROPDOWN_CACHE_MS, value });
    return value;
  });
  projectOptionsPending.set(key, request);
  const cleanup = () => { if (projectOptionsPending.get(key) === request) projectOptionsPending.delete(key); };
  void request.then(cleanup, cleanup);
  return request;
}
function loadSubsystemOptions(projectId: string, search: string, cursor?: string): Promise<SubsystemOptionsPage> {
  const keyword = search.trim();
  const key = [projectId, keyword, cursor ?? ''].join('|');
  const cached = subsystemOptionsCache.get(key);
  if (cached && cached.expires > Date.now()) return Promise.resolve(cached.value);
  const pending = subsystemOptionsPending.get(key);
  if (pending) return pending;
  const request = http.get<{ items: BusinessRecord[]; nextCursor?: string }>('/api/delivery-migrated/software-licenses/subsystems', {
    params: { search: keyword, cursor, pageSize: 20, projectId },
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
interface LicenseChannel extends CloudChannel { channel_mac: string }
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
  return result;
}

/** 9527 submitLicenseApply.vue 完整复刻：字段、枚举、显隐、校验全部对照 app.js 原始定义 */
export default function LicenseCreateForm({ initialValues, onSaved, mobile = false }: LicenseCreateFormProps = {}) {
  const [form] = Form.useForm();
  const restored = useMemo(() => restoredFormValues(initialValues), [initialValues]);
  const [creatingProject, setCreatingProject] = useState(false);
  const [projectOptions, setProjectOptions] = useState<Project[]>([]);
  const [projectLoading, setProjectLoading] = useState(false);
  const [projectPage, setProjectPage] = useState(1);
  const [projectTotal, setProjectTotal] = useState(0);
  const [projectSearch, setProjectSearch] = useState('');
  const [restoredProjectOption, setRestoredProjectOption] = useState<{ value: string; label: string }>();
  const projectRequest = useRef(0);
  const [attachmentUploading, setAttachmentUploading] = useState(false);
  const [subsystems, setSubsystems] = useState<BusinessRecord[]>([]);
  const [subsystemLoading, setSubsystemLoading] = useState(false);
  const [subsystemCursor, setSubsystemCursor] = useState<string>();
  const [subsystemSearch, setSubsystemSearch] = useState('');
  const [selectedSubsystem, setSelectedSubsystem] = useState<{ source: 'base'; id: string; [key: string]: unknown }>();
  const [selectedSubsystemRecord, setSelectedSubsystemRecord] = useState<BusinessRecord>();
  const [editingSubsystem, setEditingSubsystem] = useState<BusinessRecord | null>(null);
  const [creatingSubsystem, setCreatingSubsystem] = useState<{ id: string; name: string; address?: string } | null>(null);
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
  const [contractKeyword, setContractKeyword] = useState('');
  const [contractList, setContractList] = useState<ErpContractOption[]>([]);
  const [contractRevision, setContractRevision] = useState(0);
  const contractRequest = useRef(0);
  const contractForce = useRef(false);
  const projectSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const subsystemSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contractSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (projectSearchTimer.current) clearTimeout(projectSearchTimer.current);
    if (subsystemSearchTimer.current) clearTimeout(subsystemSearchTimer.current);
    if (contractSearchTimer.current) clearTimeout(contractSearchTimer.current);
  }, []);
  const validContractCode = useRef('');
  const apply = Form.useWatch('apply_type', form) ?? restored.apply_type ?? 0,
    software = Form.useWatch('software_type', form) ?? restored.software_type,
    expiry = Form.useWatch('expire_time', form) ?? restored.expire_time,
    brand = Form.useWatch('equipment_brand', form) ?? restored.equipment_brand,
    registration = Form.useWatch('resign_type', form),
    environment = Form.useWatch('develop_environment', form),
    checkFunc: string[] = Form.useWatch('check_func', form) ?? [];
  const devEnvTest = environment === '测试环境';
  const show = licenseVisibility(apply, software, expiry, brand, devEnvTest);
  const showOpenPlatformSoftware = apply === 3 && devEnvTest;
  const manualSoftwareSystem = apply === 3 && devEnvTest;
  const approvalSoftwareOptions = approvalDefinition?.fields.find(field => field.name === '软件类型')
    ?.options.map(option => option.text) ?? [];
  const allowedSoftwareNames = apply === 3 && devEnvTest && approvalSoftwareOptions.length
    ? approvalSoftwareOptions.map(normalizeLicenseSoftwareName) : null;
  const watchedProjectId = Form.useWatch('related_project_id', form);
  const relatedProjectId: string | undefined = devEnvTest ? undefined
    : typeof watchedProjectId === 'string' && watchedProjectId
      ? watchedProjectId
      : typeof restored.related_project_id === 'string' ? restored.related_project_id : undefined;
  const watchedProjectName = Form.useWatch('related_project_name', form);
  const relatedProjectName: string | undefined = devEnvTest ? undefined
    : typeof watchedProjectName === 'string' && watchedProjectName
      ? watchedProjectName
      : typeof restored.related_project_name === 'string' ? restored.related_project_name : undefined;
  const watchedSoftwareSystem = Form.useWatch('software_system', form);
  const softwareSystem: string | undefined = typeof watchedSoftwareSystem === 'string' && watchedSoftwareSystem
    ? watchedSoftwareSystem
    : typeof restored.software_system === 'string' ? restored.software_system : undefined;
  const watchedValues = Form.useWatch([], form) ?? restored;
  const extensions = Form.useWatch('extension_projects', form) as ExtensionProject[] | undefined;
  const selectedCloudIds = Form.useWatch('cloud_channel_ids', form) as string[] | undefined;
  const selectedLicenseChannels = Form.useWatch('channel_result', form) as LicenseChannel[] | undefined;
  const cloudField = approvalDefinition?.fields.find(field => field.name === '云车场通道明细');
  let cloudRequired = false;
  let cloudConditionError = '';
  try {
    cloudRequired = apply === 2 && checkFunc.some(value => String(value).includes('云托管服务')) ||
      !!cloudField && cloudField.visible !== false &&
      licenseApprovalFieldVisible(cloudField.displayCondition,
        licenseApprovalMappedValues(approvalDefinition?.fields ?? [], watchedValues));
  } catch (failure) { cloudConditionError = (failure as Error).message; }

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
    if (!show.channels || !selectedSubsystem?.id) {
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
  }, [show.channels, selectedSubsystem?.id, software]);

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
    if (typeof restored.related_project_id === 'string' && restored.related_project_id) {
      setRestoredProjectOption({
        value: restored.related_project_id,
        label: String(restored.related_project_name ?? restored.pro_name ?? '原关联项目'),
      });
    } else {
      setRestoredProjectOption(undefined);
    }
    setSelectedSubsystemRecord(undefined);
    setError('');
  }, [form, restored, initialValues?.id]);

  useEffect(() => {
    setSubsystemSearch('');
    setSubsystems([]);
    setSubsystemCursor(undefined);
    setContractKeyword('');
    if (contractSearchTimer.current) clearTimeout(contractSearchTimer.current);
    if (relatedProjectId) void searchSubsystems('');
    else setSubsystemLoading(false);
  }, [relatedProjectId]);

  useEffect(() => {
    const request = ++contractRequest.current;
    setContractList([]);
    setContractError('');
    if (!relatedProjectId) {
      setContractLoading(false);
      return;
    }
    setContractLoading(true);
    const force = contractForce.current;
    contractForce.current = false;
    loadContractOptions(relatedProjectId, force).then(items => {
      if (request === contractRequest.current) setContractList(items);
    }).catch(failure => {
      if (request !== contractRequest.current) return;
      setContractList([]);
      setContractError(getErrorMessage(failure, '销售合同读取失败，请重试'));
    }).finally(() => {
      if (request === contractRequest.current) setContractLoading(false);
    });
  }, [relatedProjectId, contractRevision]);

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
    setLoading(true);
    setError('');
    http
      .post<{ data: LicenseOptionData }>('/api/delivery-migrated/software-licenses/options', {
        apply_type: apply, refresh: false,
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
        // 9527 行为对齐：字典不可用时用静态兜底表，不阻断表单
        if (!cancelled)
          setDict({
            apply_type: LICENSE_APPLY_TYPE_FALLBACK.map((i) => i.name),
            resign_source: LICENSE_REG_SOURCE_FALLBACK,
            software_type: LICENSE_SOFTWARE_TYPE_FALLBACK,
            resign_type: LICENSE_REG_TYPE_FALLBACK,
            func_list: LICENSE_FUNC_FALLBACK,
            is_dealer: false,
            service_company: [],
          });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apply, form]);

  /** 切换申请类型：仅清理原类型专属字段，公共字段保留不动 */
  function changeApplyType(val: number) {
    if (val === apply) return;
    const patch: Record<string, unknown> = { apply_type: val };
    if (apply === 3) {
      Object.assign(patch, {
        develop_environment: undefined,
        project_cooperation_mode: undefined,
        operator_name: undefined,
        pro_user: undefined,
        pro_name: undefined,
      });
    }
    if (apply === 1) patch.resign_type_name = undefined;
    if (val === 1) patch.resign_type_name = '特殊注册';
    if (val === 1 || val === 3) {
      Object.assign(patch, { time_from: undefined, time_to: undefined });
    }
    form.setFieldsValue(patch);
  }

  function changeDevelopEnvironment(value: string) {
    setSelectedSubsystem(undefined);
    setSelectedSubsystemRecord(undefined);
    setRestoredSubsystemOption(undefined);
    setContractList([]);
    form.setFieldsValue({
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

  async function searchProjects(search: string, page = 1) {
    const request = ++projectRequest.current;
    setProjectLoading(true);
    try {
      const result = await loadProjectOptions(search, page);
      if (request !== projectRequest.current) return;
      setProjectOptions(previous => page > 1 ? [...previous, ...result.items] : result.items);
      setProjectTotal(result.total);
      setProjectPage(page);
    } catch (failure) {
      if (request === projectRequest.current) setError(getErrorMessage(failure, '项目档案读取失败，请重试'));
    } finally {
      if (request === projectRequest.current) setProjectLoading(false);
    }
  }

  function chooseProject(projectId: string) {
    const project = projectOptions.find(item => item.id === projectId);
    const name = project?.name ?? (restoredProjectOption?.value === projectId ? String(restoredProjectOption.label) : '');
    setRestoredProjectOption(undefined);
    setSelectedSubsystem(undefined);
    setSelectedSubsystemRecord(undefined);
    setContractList([]);
    form.setFieldsValue({
      related_project_id: projectId,
      related_project_name: name,
      subsystem_id: undefined,
      pro_name: undefined,
      park_code: undefined,
      contract_code: undefined,
      contract_pro_name: undefined,
      contract_customer: undefined,
      contract_seller: undefined,
      seller_user: undefined,
      cloud_channel_ids: [],
      channel_result: [],
    });
  }

  function projectCreated(project?: Project) {
    setCreatingProject(false);
    if (!project) return;
    clearProjectOptionsCache();
    setProjectOptions(previous => [project, ...previous.filter(item => item.id !== project.id)]);
    setRestoredProjectOption(undefined);
    setSelectedSubsystem(undefined);
    setSelectedSubsystemRecord(undefined);
    setContractList([]);
    form.setFieldsValue({
      related_project_id: project.id,
      related_project_name: project.name,
      subsystem_id: undefined,
      pro_name: undefined,
      park_code: undefined,
      contract_code: undefined,
      contract_pro_name: undefined,
      contract_customer: undefined,
      contract_seller: undefined,
      seller_user: undefined,
      cloud_channel_ids: [],
      channel_result: [],
    });
  }

  async function searchSubsystems(search: string, cursor?: string) {
    if (!relatedProjectId) {
      setSubsystems([]);
      setSubsystemCursor(undefined);
      setSubsystemLoading(false);
      return;
    }
    const request = ++subsystemRequest.current;
    setSubsystemLoading(true);
    try {
      const result = await loadSubsystemOptions(relatedProjectId, search, cursor);
      if (request !== subsystemRequest.current) return;
      setSubsystems(previous => cursor ? [...previous, ...result.items] : result.items);
      setSubsystemCursor(result.nextCursor);
    } catch (failure) {
      if (request === subsystemRequest.current) setError(getErrorMessage(failure, '关联项目的子系统读取失败，请重试'));
    } finally {
      if (request === subsystemRequest.current) setSubsystemLoading(false);
    }
  }

  function applySubsystemRecord(record: BusinessRecord) {
    const item = normalizeSubsystemRecordCounts(record);
    const softwareName = String(item.values['软件类型'] ?? '').trim();
    const softwareType = dict?.software_type.find(option => normalizeLicenseSoftwareName(option.name) === normalizeLicenseSoftwareName(softwareName));
    const archiveSystem = String(item.values['软件系统'] ?? '').trim();
    const archiveSoftwareSystem = (SOFTWARE_SYSTEM_OPTIONS as readonly string[]).includes(archiveSystem) ? archiveSystem : undefined;
    const allowedForApply = !allowedSoftwareNames ||
      allowedSoftwareNames.includes(normalizeLicenseSoftwareName(softwareName));
    setSelectedSubsystem({ source: 'base', id: item.id });
    setSelectedSubsystemRecord(item);
    setRestoredSubsystemOption(undefined);
    form.setFieldsValue({
      subsystem_id: item.id,
      pro_name: item.name,
      related_project_name: (item.labels['所属项目'] ?? []).join('、') || relatedProjectName,
      park_code: String(item.values['业务系统parkcode'] ?? ''),
      ...(archiveSoftwareSystem ? { software_system: archiveSoftwareSystem } : {}),
      software_type: allowedForApply ? softwareType?.id : undefined,
      extension_projects: (Array.isArray(extensions) ? extensions : []).filter(row => row.subsystem_id !== item.id),
      cloud_channel_ids: [],
      channel_result: [],
    });
    setError(!softwareType ? '所选子系统的软件类型缺少授权字典映射，请先补齐映射'
      : !allowedForApply ? '所选子系统的软件类型不在开放平台可申请范围，请重新选择' : '');
  }

  function chooseSubsystem(id: string) {
    const item = subsystems.find(record => record.id === id);
    if (!item) return;
    applySubsystemRecord(item);
  }
  function baseProjectRecordId(project: Project | undefined, fallbackId?: string) {
    const fromNo = /^BASE-(rec[a-zA-Z0-9]+)$/.exec(project?.projectNo ?? '');
    if (fromNo) return fromNo[1];
    return fallbackId && /^rec[a-zA-Z0-9]+$/.test(fallbackId) ? fallbackId : '';
  }
  async function openSubsystemCreate() {
    setSubsystemDropdownOpen(false);
    if (!relatedProjectId) return;
    const local = projectOptions.find(item => item.id === relatedProjectId);
    const name = local?.name || relatedProjectName || '';
    const localBaseId = baseProjectRecordId(local, relatedProjectId);
    if (localBaseId) {
      setCreatingSubsystem({ id: localBaseId, name, address: local?.address });
      return;
    }
    try {
      const detail = (await http.get<Project>(`/api/delivery-migrated/projects/${relatedProjectId}`)).data;
      const baseId = baseProjectRecordId(detail, relatedProjectId);
      if (baseId) {
        setCreatingSubsystem({ id: baseId, name: detail.name || name, address: detail.address || undefined });
        return;
      }
    } catch { /* fallthrough */ }
    message.warning('关联项目尚未关联正式项目档案，无法创建子系统');
  }
  /** 9527 changeSoftwareType：非 MQTT 清空通道 */
  function changeSoftwareType(val: number) {
    if (![2, 11].includes(val)) form.setFieldsValue({ channel_result: [] });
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

  /** 选中销售合同回填合同编号/合同项目名/客户/销售方 + 销售负责人 */
  function chooseContract(item: ErpContractOption) {
    validContractCode.current = item.docNo;
    const salesName = String(item.salesName ?? item.owner ?? '').trim();
    form.setFieldsValue({
      contract_code: item.docNo,
      contract_pro_name: item.title,
      erp_pro_name: item.title,
      contract_customer: item.customerName ?? '',
      contract_seller: salesName,
      seller_user: salesName,
    });
  }

  async function submit() {
    if (!approvalDefinition || approvalFieldsLoading || approvalFieldsError) {
      setError(approvalFieldsError || '请先读取当前审批资料后再提交');
      return;
    }
    let v: Record<string, unknown>;
    try {
      v = { ...restored, ...await form.validateFields() };
    } catch {
      setError('请补齐表单中的必填项后再提交');
      return;
    }
    const msg = licenseSubmissionError(v);
    if (msg) {
      setError(msg);
      return;
    }
    if (apply === 0 && registration === 1 && v.extension_projects !== undefined &&
      (!Array.isArray(v.extension_projects) || v.extension_projects.some(row =>
        !row || row.subsystem_ref?.source !== 'base' || row.subsystem_id !== row.subsystem_ref.id ||
        row.subsystem_id === selectedSubsystem?.id) ||
        new Set(v.extension_projects.map(row => row.subsystem_id)).size !== v.extension_projects.length)) {
      setError('其他延期子系统必须重新从正式目录选择，不能手填、重复或包含主子系统');
      return;
    }
    if (cloudConditionError || cloudRequired && (!cloudReady || cloudLoading || cloudError ||
      !selectedCloudIds?.length || selectedCloudIds.some(id => !cloudChannels.some(channel => channel.id === id)))) {
      setError(cloudConditionError || cloudError || '请读取真实云通道目录并重新选择有效通道');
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
      const trustedFields = new Set((approvalDefinition?.fields ?? [])
        .filter(field => ['项目信息及车场编码', '云车场通道明细'].includes(field.name)).map(field => field.id));
      const safeValues = { ...v };
      for (const alias of ['approval_channel_rows', 'channel_rows', 'approval_extension_projects']) delete safeValues[alias];
      const payload = {
        ...safeValues, id: initialValues?.id, subsystem_ref: selectedSubsystem, request_id: submissionRequest.current,
        extension_projects: apply === 0 && registration === 1 ? (v.extension_projects ?? []) : [],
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

  const applyTypeOptions =
    dict?.apply_type
      .map((label, value) => ({ label, value }))
      .filter((o) => [0, 1, 2, 3].includes(o.value)) ??
    LICENSE_APPLY_TYPE_FALLBACK.map((i) => ({ label: i.name, value: i.id }));
  const softwareOptions = (dict?.software_type ?? LICENSE_SOFTWARE_TYPE_FALLBACK)
    .filter(item => !allowedSoftwareNames ||
      allowedSoftwareNames.includes(normalizeLicenseSoftwareName(item.name)))
    .filter(item => !(show.softwareSystem && softwareSystem) ||
      (SOFTWARE_TYPES_BY_SYSTEM[softwareSystem as SoftwareSystem] ?? [])
        .some(name => normalizeLicenseSoftwareName(name) === normalizeLicenseSoftwareName(item.name)))
    .map((item) => ({
      label: item.name,
      value: item.id,
    }));
  const editableSubsystem = selectedSubsystemRecord ??
    subsystems.find(item => item.id === selectedSubsystem?.id);
  const regTypeOptions = (dict?.resign_type ?? LICENSE_REG_TYPE_FALLBACK).map((label, value) => ({ label, value }));
  const funcOptions = (dict?.func_list ?? LICENSE_FUNC_FALLBACK).map((value) => ({ label: value, value }));

  return (
    <Form form={form} layout="vertical" className={mobile ? 'license-create-mobile' : undefined} initialValues={{ ...restored, apply_type: restored.apply_type ?? 0 }} preserve={false}>
      {error && <Alert type="warning" message={error} className="mb-4" closable onClose={() => setError('')} />}
      {[
        'contract_customer', 'contract_seller', 'contract_pro_name', 'erp_pro_name',
        'related_project_name', 'time_from', 'time_to',
        ...(initialValues?.id ? [] : ['park_code']),
      ].map(name => (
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
            onChange={value => changeDevelopEnvironment(String(value))} />
        </Form.Item>}
        {show.relatedProject && (
          <Form.Item name="related_project_id" label="关联项目" required className="mb-5 min-w-0"
            rules={[{ required: true, message: '请选择关联项目' }]}>
            <Select showSearch filterOption={false} loading={projectLoading}
              placeholder="搜索并选择关联项目"
              onOpenChange={open => { if (open && !projectOptions.length) void searchProjects(''); }}
              dropdownRender={menu => (
                <div className="flex flex-col">
                  {menu}
                  <div className="sticky bottom-0 z-10 border-t bg-background p-1.5">
                    <Button block disabled={loading} className="h-9 justify-center gap-1"
                      onMouseDown={event => event.preventDefault()}
                      onClick={() => setCreatingProject(true)}>
                      <Plus size={14} />新增项目
                    </Button>
                  </div>
                </div>
              )}
              onSearch={search => {
                setProjectSearch(search);
                if (projectSearchTimer.current) clearTimeout(projectSearchTimer.current);
                projectSearchTimer.current = setTimeout(() => void searchProjects(search), 300);
              }}
              onPopupScroll={event => {
                const element = event.currentTarget;
                if (projectOptions.length < projectTotal && !projectLoading &&
                  element.scrollTop + element.clientHeight >= element.scrollHeight - 12)
                  void searchProjects(projectSearch, projectPage + 1);
              }}
              onChange={projectId => chooseProject(String(projectId))}
              options={[
                ...(restoredProjectOption && !projectOptions.some(item => item.id === restoredProjectOption.value)
                  ? [restoredProjectOption] : []),
                ...projectOptions.map(item => ({
                  value: item.id,
                  label: item.projectNo ? `${item.name} · ${item.projectNo}` : item.name,
                })),
              ]} />
          </Form.Item>
        )}
        {!devEnvTest && <div className={`flex items-end gap-2${mobile ? ' license-subsystem-row' : ''}`}>
          <Form.Item name="subsystem_id" label="子系统" required className="mb-5 min-w-0 flex-1" rules={[{ required: true, message: '请选择子系统' }]}>
            <Select showSearch filterOption={false} loading={subsystemLoading} disabled={!relatedProjectId}
              open={subsystemDropdownOpen}
              onDropdownVisibleChange={open => {
                setSubsystemDropdownOpen(open);
                if (open && !subsystems.length && relatedProjectId) void searchSubsystems('');
              }}
              placeholder={relatedProjectId ? '搜索并选择关联该项目的子系统' : '请先选择关联项目'}
              onSearch={search => {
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
                  {relatedProjectId && <div className="sticky bottom-0 z-10 border-t bg-background p-1.5">
                    <Button block disabled={loading} className="h-9 justify-center gap-1"
                      onMouseDown={event => event.preventDefault()}
                      onClick={() => { void openSubsystemCreate(); }}>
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
        {show.softwareSystem && <Form.Item name="software_system" label="软件系统" required
          rules={[{ required: true, message: manualSoftwareSystem ? '请选择软件系统' : '所选子系统缺少软件系统，请先编辑子系统补齐' }]}>
          <Select options={SOFTWARE_SYSTEM_OPTIONS.map(system => ({ label: system, value: system }))}
            disabled={!manualSoftwareSystem || loading} loading={loading}
            placeholder={manualSoftwareSystem ? '请选择' : '由所选子系统带出'}
            onChange={() => form.setFieldsValue({ software_type: undefined })} />
        </Form.Item>}
        {(show.software || showOpenPlatformSoftware) && <Form.Item name="software_type" label="软件类型" required
          rules={[{ required: true, message: show.software ? '所选子系统缺少软件类型，请先编辑子系统补齐' : '请选择软件类型' }]}>
          <Select options={softwareOptions} disabled={show.software} loading={loading}
            placeholder={show.software ? '由所选子系统带出' : '请选择'}
            onChange={changeSoftwareType} />
        </Form.Item>}
        {show.mpgs && select('mpgsType', 'MPGS类型', LICENSE_MPGS_OPTIONS)}
        {show.cloud && select('cloudAccesstype', '云门禁类型', LICENSE_CLOUD_OPTIONS)}
        {show.seller && input('seller_user', '销售负责人', true, true)}
        {show.sellerTestEnv && input('seller_user', '销售负责人', false, true)}
        {show.parkCode && initialValues?.id && input('park_code', '车场编码', true)}
        {show.coopMode && select('project_cooperation_mode', '项目合作模式', LICENSE_COOP_MODE_OPTIONS)}
        {show.registration && select('resign_type', '注册类型', regTypeOptions, apply === 0)}
        {show.specialRegistration && (
          <Form.Item label="注册类型" required>
            <Input value="特殊注册" disabled />
          </Form.Item>
        )}
        {(cloudRequired || cloudConditionError) && <div>
          <Form.Item name="cloud_channel_ids" label="云车场通道明细"
            rules={[{ required: true, message: '请选择正式云通道' }]}>
            <Select mode="multiple" loading={cloudLoading} disabled={!cloudReady || cloudLoading}
              options={cloudChannels.map(channel => ({
                value: channel.id, label: [channel.name, channel.code, channel.id].filter(Boolean).join(' · '),
              }))} placeholder="请选择真实云通道" />
          </Form.Item>
          {(cloudError || cloudConditionError) && <Alert type="warning" message={cloudError || cloudConditionError} />}
          {selectedCloudIds?.some(id => !cloudChannels.some(channel => channel.id === id)) && cloudReady &&
            <Alert type="warning" message="原申请存在已失效通道，请移除后重新选择" />}
          <Button size="small" loading={cloudLoading} onClick={() => setCloudRevision(value => value + 1)}>重新读取云通道</Button>
        </div>}
        {show.contractCode && <div>
          <Form.Item name="contract_code" label="销售合同" required rules={[{ required: true, message: '请选择销售合同' }]}>
            <Select
              showSearch
              filterOption={(_input, option) => {
                const keyword = contractKeyword.toLowerCase();
                if (!keyword) return true;
                return String(option?.label ?? '').toLowerCase().includes(keyword);
              }}
              onOpenChange={open => {
                if (open) return;
                if (contractSearchTimer.current) clearTimeout(contractSearchTimer.current);
                setContractKeyword('');
              }}
              onSearch={search => {
                if (contractSearchTimer.current) clearTimeout(contractSearchTimer.current);
                contractSearchTimer.current = setTimeout(() => setContractKeyword(search.trim()), 300);
              }}
              disabled={!relatedProjectId}
              onSelect={(_, option: { item?: ErpContractOption }) => {
                const item = option?.item;
                if (!item) return;
                const reject = erpContractStatusRejectMessage(item.approvalStatus);
                if (reject) {
                  message.warning(reject);
                  form.setFieldsValue({ contract_code: validContractCode.current || undefined });
                  return;
                }
                chooseContract(item);
              }}
              options={contractList.map((item) => ({
                value: item.docNo,
                label: `${item.docNo} · ${item.title}${item.customerName ? `（${item.customerName}）` : ''} · ${erpContractStatusLabel(item.approvalStatus)}`,
                item,
              }))}
              labelRender={option => {
                if (option.value === restored.contract_code && restored.contract_pro_name)
                  return `${String(option.value)} · ${String(restored.contract_pro_name)}`;
                return option.label ?? option.value;
              }}
              notFoundContent={contractLoading
                ? <Skeleton.Input active block style={{ width: 220 }} />
                : contractError || (relatedProjectId ? '该项目暂无关联销售合同' : '请先选择关联项目')}
              placeholder={relatedProjectId ? '选择关联该项目的销售合同' : '请先选择关联项目'}
              loading={contractLoading}
            />
          </Form.Item>
          {contractError && <Alert type="warning" className="mb-4" message={contractError}
            action={<Button type="link" size="small" onClick={() => {
              contractForce.current = true;
              setContractRevision(value => value + 1);
            }}>重试</Button>} />}
        </div>}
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
            <Form.Item
              name="check_func"
              label="申请功能"
              dependencies={['other_func_name']}
              rules={[{
                validator: (_rule, value: unknown) =>
                  (Array.isArray(value) && value.length > 0) ||
                  String(form.getFieldValue('other_func_name') ?? '').trim()
                    ? Promise.resolve()
                    : Promise.reject(new Error('请选择申请功能或填写其他申请功能')),
              }]}
            >
              <Select mode="multiple" options={funcOptions} placeholder="请选择" />
            </Form.Item>
            <Form.Item name="other_func_name" label="其他申请功能">
              <Input />
            </Form.Item>
            {(checkFunc.includes('非艾支付渠道申请') || checkFunc.includes('非艾支付进件入口申请')) && (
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
        {show.channels && <Form.Item label="申请通道" required>
          {licenseChannelError && <Alert type="warning" message={licenseChannelError}
            action={<Button type="link" size="small" onClick={() => setCloudRevision(value => value + 1)}>重试</Button>} />}
          {licenseChannelLoading && <p className="text-sm text-muted-foreground">正在读取项目通道</p>}
          {!licenseChannelLoading && !licenseChannelError && !licenseChannels.length &&
            <Alert type="warning" message="当前正式车场暂无可申请通道，请先在源系统维护通道" />}
          <div className="space-y-2">
            {licenseChannels.map(channel => {
              const selected = (selectedLicenseChannels ?? []).find(row => row.id === channel.id);
              return <div key={channel.id} className="flex items-center gap-3 rounded border p-2">
                <Checkbox checked={Boolean(selected)} disabled={licenseChannelLoading}
                  onChange={event => {
                    const current = selectedLicenseChannels ?? [];
                    const next = event.target.checked
                      ? [...current.filter(row => row.id !== channel.id), { ...channel, channel_mac: '' }]
                      : current.filter(row => row.id !== channel.id);
                    form.setFieldValue('channel_result', next);
                  }}>
                  {channel.name || '未命名通道'}{channel.code ? `（${channel.code}）` : ''}
                </Checkbox>
                {selected && <Input value={selected.channel_mac} placeholder="填写通道MAC地址"
                  onChange={event => form.setFieldValue('channel_result',
                    (selectedLicenseChannels ?? []).map(row => row.id === channel.id
                      ? { ...row, channel_mac: event.target.value } : row))}
                  className="max-w-xs" />}
              </div>;
            })}
          </div>
        </Form.Item>}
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
      </div>
      <LicenseApprovalFields form={form} definition={approvalDefinition} loading={approvalFieldsLoading}
        error={approvalFieldsError} retry={() => setApprovalFieldsRevision(value => value + 1)} disabled={loading} />
      <Button type="primary" block={mobile} loading={loading} disabled={attachmentUploading || approvalFieldsLoading || cloudLoading} onClick={submit}>
        提交申请（将自动发起飞书审批）
      </Button>
      {creatingProject && <ProjectFormDialog open onOpenChange={open => setCreatingProject(open)} onSaved={projectCreated} />}
      {creatingSubsystem && <SubsystemCreateDialog
        key={`create-${creatingSubsystem.id}`}
        open
        initialProject={creatingSubsystem}
        onOpenChange={open => { if (!open) setCreatingSubsystem(null); }}
        onCreated={result => {
          const record = normalizeSubsystemRecordCounts(result.record);
          clearSubsystemOptionsCache(relatedProjectId);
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
          clearSubsystemOptionsCache(relatedProjectId);
          setSubsystems(previous => previous.map(item => item.id === normalized.id ? normalized : item));
          applySubsystemRecord(normalized);
        }}
      />}
    </Form>
  );
}
