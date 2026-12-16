import { useRef, useState } from 'react';
import { Alert, Button, DatePicker, Form, Input, InputNumber, Select, Space, type FormInstance } from 'antd';
import dayjs from 'dayjs';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import {
  LICENSE_APPROVAL_EXISTING_FIELDS,
  licenseApprovalFieldVisible,
  licenseApprovalMappedValues,
  type LicenseApprovalDefinition,
  type LicenseApprovalField,
} from '@shared/delivery-source/license-approval-fields';

type FieldPath = Array<string | number>;
interface DirectoryOption { value: string; label: string }

/** 只接收真实目录返回项，搜索文字不能作为人员或部门标识提交。 */
function ApprovalDirectorySelect({ kind, multiple, value, onChange, disabled, id, labelKey }: {
  kind: 'user' | 'department';
  multiple: boolean;
  value?: string[];
  onChange?: (value: string[]) => void;
  disabled?: boolean;
  id?: string;
  labelKey: string;
}) {
  const form = Form.useFormInstance();
  const savedLabels = Form.useWatch(['approval_field_labels', labelKey], form) as DirectoryOption[] | undefined;
  const [options, setOptions] = useState<DirectoryOption[]>([]);
  const [selected, setSelected] = useState<DirectoryOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const request = useRef(0);
  async function search(keyword: string) {
    setQuery(keyword);
    const current = ++request.current;
    if (!keyword.trim()) { setOptions([]); setError(''); setLoading(false); return; }
    setLoading(true);
    setError('');
    try {
      const response = await http.post<{ items: DirectoryOption[]; message?: string }>(
        '/api/delivery-migrated/software-licenses/approval-directory', { kind, query: keyword },
      );
      if (current !== request.current) return;
      setOptions(response.data.items);
      setError(response.data.items.length ? '' : response.data.message || '没有匹配结果，请修改名称重试');
    } catch (failure) {
      if (current !== request.current) return;
      const fallback = (failure as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setOptions([]);
      setError(getErrorMessage(failure, fallback || '目录读取失败，请重试'));
    } finally {
      if (current === request.current) setLoading(false);
    }
  }
  const retained = (value ?? []).map(value => ({
    value, label: kind === 'user' ? '已选人员（姓名待核实）' : '已选部门（名称待核实）',
  }));
  const available = [...new Map([...retained, ...(Array.isArray(savedLabels) ? savedLabels : []), ...selected, ...options]
    .map(option => [option.value, option])).values()];
  return <div>
    <Select id={id} showSearch allowClear disabled={disabled} mode={multiple ? 'multiple' : undefined}
      value={multiple ? value : value?.[0]} options={available} loading={loading} filterOption={false}
      onSearch={keyword => { void search(keyword); }}
      onChange={next => {
        const ids = Array.isArray(next) ? next : next ? [next] : [];
        const verified = available.filter(option => ids.includes(option.value));
        setSelected(verified);
        // 保存目录返回的展示名称用于重开回显，审批值仍只使用真实标识数组。
        form.setFieldValue(['approval_field_labels', labelKey], verified);
        onChange?.(verified.map(option => option.value));
      }}
      placeholder={kind === 'user' ? '输入姓名，选择真实人员' : '输入部门名称，选择真实部门'}
      notFoundContent={loading ? '正在读取目录' : error || '输入名称搜索'} className="w-full" />
    {error && <p role="status" className="text-sm text-muted-foreground">
      {error}
      <Button type="link" size="small" disabled={!query || loading} onClick={() => { void search(query); }}>重试</Button>
    </p>}
  </div>;
}

const supported = new Set(['input', 'textarea', 'amount', 'radioV2', 'checkboxV2', 'contact', 'department', 'date', 'dateInterval', 'fieldList']);
const displayLabel = (name: string) => name === 'DateInterval' ? '开通时间' : name;

function ApprovalField({ field, path, absolutePath = path, values, disabled }: {
  field: LicenseApprovalField;
  path: FieldPath;
  absolutePath?: FieldPath;
  values: Record<string, unknown>;
  disabled: boolean;
}) {
  if (field.visible === false) return null;
  let conditionError = '';
  try { if (!licenseApprovalFieldVisible(field.displayCondition, values)) return null; }
  catch (failure) { conditionError = (failure as Error).message; }
  const label = displayLabel(field.name);
  if (conditionError || !supported.has(field.type)) {
    if (!field.required && !conditionError) return null;
    return <Form.Item name={path} label={label}
      rules={[{ validator: () => Promise.reject(new Error(conditionError || `「${label}」暂不支持在线填写，请联系管理员核对`)) }]}>
      <Alert type="warning" message={conditionError || `「${label}」暂不支持在线填写，请联系管理员核对`} />
    </Form.Item>;
  }
  const rules = field.required ? [{ required: true, message: `请填写${label}` }] : [];
  if (field.type === 'fieldList') {
    return <Form.Item label={label} required={field.required}>
      <Form.List name={path} rules={field.required ? [{ validator: (_rule, rows: unknown[]) =>
        rows?.length ? Promise.resolve() : Promise.reject(new Error(`请补充${label}`)) }] : []}>
        {(rows, actions, meta) => <>
          {rows.map(row => <div key={row.key} className="mb-3 rounded-md border p-3">
            {(field.children ?? []).map(child => <Form.Item noStyle shouldUpdate key={child.id}>
              {({ getFieldValue }) => <ApprovalField field={child} path={[row.name, child.id]}
                absolutePath={[...absolutePath, row.name, child.id]}
                values={getFieldValue([...absolutePath, row.name]) ?? {}} disabled={disabled} />}
            </Form.Item>)}
            <Button danger disabled={disabled} onClick={() => actions.remove(row.name)}>移除此行</Button>
          </div>)}
          <Button disabled={disabled} onClick={() => actions.add({})}>添加{label}</Button>
          <Form.ErrorList errors={meta.errors} />
        </>}
      </Form.List>
    </Form.Item>;
  }
  if (field.type === 'date' || field.type === 'dateInterval') {
    const interval = field.type === 'dateInterval';
    return <Form.Item name={path} label={label} rules={rules} required={field.required}
      getValueProps={value => ({ value: interval
        ? value?.start && value?.end ? [dayjs(value.start), dayjs(value.end)] : null
        : value ? dayjs(value) : null })}
      getValueFromEvent={value => interval
        ? value ? { start: value[0]?.toISOString(), end: value[1]?.toISOString() } : undefined
        : value?.toISOString()}>
      {interval ? <DatePicker.RangePicker disabled={disabled} className="w-full" />
        : <DatePicker disabled={disabled} className="w-full" />}
    </Form.Item>;
  }
  const choices = field.options.map(option => ({ label: option.text, value: option.value }));
  return <Form.Item name={path} label={label} rules={rules} required={field.required}>
    {field.type === 'contact' || field.type === 'department'
      ? <ApprovalDirectorySelect kind={field.type === 'contact' ? 'user' : 'department'}
        multiple={field.multiple ?? field.type === 'department'} disabled={disabled} labelKey={absolutePath.join('.')} />
      : field.type === 'radioV2' || field.type === 'checkboxV2'
        ? <Select options={choices} mode={field.type === 'checkboxV2' ? 'multiple' : undefined}
          placeholder={`请选择${label}`} disabled={disabled} allowClear />
        : field.type === 'amount'
          ? <InputNumber disabled={disabled} precision={2} placeholder={`请填写${label}`} className="w-full" />
        : field.type === 'textarea'
          ? <Input.TextArea disabled={disabled} maxLength={4000} placeholder={`请填写${label}`} />
          : <Input disabled={disabled} maxLength={2000} inputMode={label.includes('联系') ? 'tel' : 'text'}
            placeholder={`请填写${label}`} />}
  </Form.Item>;
}

/** 补充业务资料由当前审批定义决定，技术控件标识仅用于内部值关联。 */
export default function LicenseApprovalFields({ form, definition, loading, error, retry, disabled }: {
  form: FormInstance;
  definition: LicenseApprovalDefinition | null;
  loading: boolean;
  error: string;
  retry: () => void;
  disabled: boolean;
}) {
  const payload = Form.useWatch([], form) ?? {};
  const fields = definition?.fields ?? [];
  const values = licenseApprovalMappedValues(fields, payload);
  const supplements = fields.filter(field => !LICENSE_APPROVAL_EXISTING_FIELDS.has(field.name) &&
    !['项目信息及车场编码', '云车场通道明细'].includes(field.name));
  return <section className="mb-4">
    <Form.Item name="approval_field_labels" hidden><ApprovalLabelMetadata /></Form.Item>
    <Space className="mb-3">
      <span>审批补充资料</span>
      <Button size="small" loading={loading} disabled={disabled} onClick={retry}>重新读取</Button>
    </Space>
    {error && <Alert type="warning" message={error} className="mb-3" />}
    {loading && <p role="status">正在读取当前审批所需资料</p>}
    {definition && <p className="mb-3 text-sm text-muted-foreground">{definition.approvalName}</p>}
    {definition?.warnings?.map((warning, index) => <Alert key={index} type="info" message={warning} className="mb-2" />)}
    <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
      {supplements.map(field => <ApprovalField key={field.id} field={field}
        path={['approval_fields', field.id]} values={values} disabled={disabled} />)}
    </div>
  </section>;
}

function ApprovalLabelMetadata(_props: { value?: unknown; onChange?: (value: unknown) => void }) {
  return null;
}
