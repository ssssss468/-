import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Check,
  ChevronDown,
  LoaderCircle,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import type {
  BusinessRecord,
  EntityKey,
  FieldDefinition,
  FieldValue,
  ListQuery,
  StaffFeishuUser,
} from '@shared/api.interface';
import { useService } from './service-context';

export function display(record: BusinessRecord, field: string): string {
  if (record.labels[field]) return record.labels[field].join('、') || '—';
  const value: FieldValue | undefined = record.values[field];
  if (typeof value === 'boolean') return value ? '是' : '否';
  return Array.isArray(value)
    ? value.join('、') || '—'
    : String(value ?? '') || '—';
}
interface PickerProps {
  target: EntityKey;
  label?: string;
  value: string[];
  labels?: string[];
  multiple?: boolean;
  scope?: Pick<ListQuery, 'providerId' | 'status'>;
  disabled?: boolean;
  onChange: (ids: string[], labels: string[]) => void;
}
export function LinkPicker({
  target,
  label,
  value,
  labels = [],
  multiple,
  scope,
  disabled,
  onChange,
}: PickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { demo, metadata, version } = useService();
  const data = useQuery({
    queryKey: ['picker', target, demo, search, scope, version],
    queryFn: () => serviceCenter.list(target, { search, demo, pageSize: 30, ...scope }),
    enabled: open && Boolean(metadata?.connected),
  });
  const selected = (row: BusinessRecord): void => {
    const exists: boolean = value.includes(row.id);
    if (!multiple) {
      onChange([row.id], [row.name]);
      setOpen(false);
      return;
    }
    onChange(
      exists ? value.filter((id: string) => id !== row.id) : [...value, row.id],
      exists
        ? labels.filter((_: string, i: number) => value[i] !== row.id)
        : [...labels, row.name],
    );
  };
  return (
    <div className="link-picker">
      <div className="link-picker-value">
        <Button
          type="button"
          variant="outline"
          aria-label={label ?? '选择关联档案'}
          disabled={disabled}
          onClick={() => setOpen(!open)}
          className="picker-button"
        >
          {labels.length
            ? labels.join('、')
            : value.length
              ? '已选择 ' + value.length + ' 条'
              : '请选择档案'}
          <ChevronDown size={14} />
        </Button>
        {value.length > 0 && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="清除选择"
            onClick={() => onChange([], [])}
          >
            <X size={14} />
          </Button>
        )}
      </div>
      {open && (
        <div className="picker-popover">
          <div className="search-box">
            <Search size={16} />
            <Input
              aria-label={target === 'contacts' ? '搜索联系人姓名或手机号' : '搜索关联档案'}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={target === 'contacts' ? '输入姓名或手机号' : '输入名称查找'}
              autoFocus
            />
          </div>
          <div className="picker-options">
            {data.isFetching && (
              <div className="small-loading">
                <LoaderCircle className="spin" size={15} />
                正在查找
              </div>
            )}
            {data.error && (
              <p className="inline-error">{getApiErrorMessage(data.error)}</p>
            )}
            {data.data?.items.map((row: BusinessRecord) => (
              <Button
                key={row.id}
                type="button"
                variant="ghost"
                className="picker-option"
                onClick={() => selected(row)}
              >
                <span>{row.name}{target === 'contacts' && row.values['电话'] ? ' · ' + display(row, '电话') : ''}</span>
                {value.includes(row.id) && <Check size={15} />}
              </Button>
            ))}
            {!data.isFetching && !data.data?.items.length && !data.error && (
              <p className="picker-empty">未找到档案，请先在基础资料中建立。</p>
            )}
            {data.data?.hasMore && (
              <p className="picker-empty">{target === 'contacts' ? '还有更多结果，请输入更完整的姓名或手机号。' : '还有更多结果，请输入更具体的名称。'}</p>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setOpen(false)}
          >
            完成选择
          </Button>
        </div>
      )}
    </div>
  );
}
interface EditorProps {
  entity: EntityKey;
  record?: BusinessRecord;
  fixed?: Record<string, FieldValue>;
  newProjectContact?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

function StaffAccountPicker({
  value,
  onChange,
}: {
  value: StaffFeishuUser | null;
  onChange: (user: StaffFeishuUser | null) => void;
}) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const results = useQuery({
    queryKey: ['staff-feishu-users', query],
    queryFn: () => serviceCenter.searchStaffAccounts(query),
    enabled: !value && Boolean(query),
    retry: false,
  });
  return (
    <div className="editor-field full-span">
      <Label htmlFor={value ? undefined : 'staff-feishu-user'}>
        飞书用户<span className="required-mark"> *</span>
      </Label>
      {value ? (
        <div className="link-picker-value">
          <div className="readonly-value">
            {value.name}{value.department ? ' · ' + value.department : ''}
          </div>
          <Button type="button" variant="outline" onClick={() => onChange(null)}>更换</Button>
        </div>
      ) : (
        <div className="link-picker">
          <form className="search-box" onSubmit={(event) => {
            event.preventDefault();
            const keyword = search.trim();
            if (keyword && keyword === query) void results.refetch();
            else setQuery(keyword);
          }}>
            <Input
              id="staff-feishu-user"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setQuery('');
              }}
              maxLength={80}
              placeholder="输入姓名或飞书邮箱"
            />
            <Button type="submit" variant="outline" disabled={!search.trim() || results.isFetching}>
              <Search size={15} />搜索
            </Button>
          </form>
          {query && (
            <div className="picker-options" aria-live="polite">
              {results.isFetching && <p className="picker-empty">正在搜索飞书通讯录…</p>}
              {results.isError && (
                <p className="inline-error" role="alert">{getApiErrorMessage(results.error, '飞书通讯录搜索失败，请重试')}</p>
              )}
              {results.isSuccess && !results.isFetching && (
                results.data.length ? results.data.map((user) => (
                  <Button key={user.id} type="button" variant="ghost" className="picker-option" onClick={() => onChange(user)}>
                    {user.name}{user.department ? ' · ' + user.department : ''}
                  </Button>
                )) : <p className="picker-empty">未找到飞书用户，请核对姓名或邮箱。</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function RecordEditor({
  entity,
  record,
  fixed = {},
  newProjectContact = false,
  onClose,
  onSaved,
}: EditorProps) {
  const { metadata, demo, changed } = useService();
  const def = metadata.entities.find((e) => e.key === entity);
  const bindStaff = entity === 'staff' && !record && !demo;
  const [feishuUser, setFeishuUser] = useState<StaffFeishuUser | null>(null);
  const originalPhone = String(record?.values['联系电话'] ?? '');
  const [contactPhone, setContactPhone] = useState(originalPhone);
  const [contactName, setContactName] = useState('');
  const [values, setValues] = useState<Record<string, FieldValue>>(() => ({
    ...(record?.values ?? {}),
    ...fixed,
    ...(!record && def.fields.some((f) => f.key === '状态')
      ? { 状态: entity === 'staff' ? '在岗' : '有效' }
      : {}),
    ...(!record &&
    (entity === 'partyRelations' || entity === 'contactRelations')
      ? { 关系确认状态: '待核实' }
      : {}),
  }));
  const [labels, setLabels] = useState<Record<string, string[]>>(
    record?.labels ?? {},
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [requestId] = useState(() => crypto.randomUUID());
  const readOnly: boolean = Boolean(def.readOnly || !metadata.writesEnabled);
  const contactId = Array.isArray(values['联系人']) ? values['联系人'][0] : undefined;
  const originalContactId = Array.isArray(record?.values['联系人']) ? record.values['联系人'][0] : undefined;
  const canEditContactPhone = entity === 'contactRelations' && !readOnly &&
    metadata.access?.write.includes('contacts') && (newProjectContact || Boolean(contactId && originalContactId === contactId));
  const providerIds = values['所属服务商'];
  const staffReady = !bindStaff || (feishuUser && Array.isArray(providerIds) && providerIds.length === 1);
  const set = (key: string, value: FieldValue): void =>
    setValues((old) => ({ ...old, [key]: value }));
  const submit = async (): Promise<void> => {
    setError('');
    setBusy(true);
    const allowed: Record<string, FieldValue> = {};
    for (const f of def.fields)
      if (!f.readOnly && values[f.key] !== undefined && !(bindStaff && f.key === '姓名'))
        allowed[f.key] = values[f.key];
    try {
      const projectContact = canEditContactPhone && (newProjectContact || contactPhone !== originalPhone)
        ? { name: newProjectContact ? contactName.trim() : undefined, phone: contactPhone.trim() }
        : undefined;
      if (projectContact && (!/^1[3-9]\d{9}$/.test(projectContact.phone.replace(/[\s()-]/g, '')) ||
        (newProjectContact && !projectContact.name))) {
        setError(newProjectContact ? '请填写姓名和有效的 11 位手机号。' : '请输入有效的 11 位手机号。');
        return;
      }
      await serviceCenter.save(
        entity,
        { values: allowed, requestId, feishuUserId: feishuUser?.id, projectContact },
        record?.id,
        demo,
      );
      changed();
      onSaved();
      onClose();
    } catch (e: unknown) {
      setError(getApiErrorMessage(e, '保存失败，请检查资料后重试'));
    } finally {
      setBusy(false);
    }
  };
  const phoneField = canEditContactPhone && (
    <div className="editor-field" key="contact-phone">
      <Label htmlFor="edit-project-contact-phone">手机号{newProjectContact && <span className="required-mark"> *</span>}</Label>
      <Input id="edit-project-contact-phone" type="tel" maxLength={40} value={contactPhone}
        onChange={(event) => setContactPhone(event.target.value)} />
      {!newProjectContact && <p className="work-muted">更新联系人档案，关联该联系人的其他项目也会使用新号码。</p>}
    </div>
  );
  const responsibleDealer = Array.isArray(values['售后负责经销商']) ? values['售后负责经销商'][0] : undefined;
  const dealerProject = String(values['接单责任归属']) === '服务商负责';
  const render = (f: FieldDefinition) => (
    <div
      className={'editor-field' + (f.type === 'textarea' ? ' full-span' : '')}
      key={f.key}
    >
      <Label htmlFor={'edit-' + f.key}>
        {f.label}
        {(f.required || (bindStaff && f.key === '所属服务商')) && !readOnly && <span className="required-mark"> *</span>}
      </Label>
      {readOnly || f.readOnly ? (
        <div className="readonly-value">
          {record ? display(record, f.key) : '保存后生成'}
        </div>
      ) : f.type === 'link' ? (
        <LinkPicker
          target={f.target}
          scope={f.target === 'staff' && (f.key === '默认接单负责人' || f.key === '项目指定接单负责人')
            ? { status: '在岗', providerId: entity === 'providers' ? record?.id : dealerProject ? responsibleDealer : undefined }
            : undefined}
          disabled={(entity === 'providers' && f.key === '默认接单负责人' && !record) ||
            (entity === 'projects' && f.key === '项目指定接单负责人' && dealerProject && !responsibleDealer)}
          label={f.label}
          multiple={f.multiple}
          value={
            Array.isArray(values[f.key]) ? (values[f.key] as string[]) : []
          }
          labels={labels[f.key]}
          onChange={(ids, names) => {
            set(f.key, ids);
            setLabels((old) => ({ ...old, [f.key]: names }));
          }}
        />
      ) : f.type === 'select' ? (
        <Select
          value={String(values[f.key] || '__empty')}
          onValueChange={(v: string) => set(f.key, v === '__empty' ? '' : v)}
        >
          <SelectTrigger id={'edit-' + f.key}>
            <SelectValue placeholder="请选择" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__empty">请选择</SelectItem>
            {f.options?.map((option: string) => (
              <SelectItem key={option} value={option}>
                {f.optionLabels?.[option] ?? option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : f.type === 'multiSelect' ? (
        <div className="multi-options">
          {f.options?.map((option: string) => {
            const selected: string[] = Array.isArray(values[f.key])
              ? (values[f.key] as string[])
              : [];
            return (
              <label key={option}>
                <Checkbox
                  checked={selected.includes(option)}
                  onCheckedChange={(checked) =>
                    set(
                      f.key,
                      checked
                        ? [...selected, option]
                        : selected.filter((s: string) => s !== option),
                    )
                  }
                />
                {option}
              </label>
            );
          })}
        </div>
      ) : f.type === 'checkbox' ? (
        <label className="checkbox-line">
          <Checkbox
            id={'edit-' + f.key}
            checked={values[f.key] === true}
            onCheckedChange={(v) => set(f.key, v === true)}
          />
          <span>启用</span>
        </label>
      ) : f.type === 'textarea' ? (
        <Textarea
          id={'edit-' + f.key}
          value={String(values[f.key] ?? '')}
          onChange={(event) => set(f.key, event.target.value)}
          rows={3}
          maxLength={8000}
        />
      ) : (
        <Input
          id={'edit-' + f.key}
          type={f.type === 'date' ? 'date' : 'text'}
          value={String(values[f.key] ?? '')}
          onChange={(event) => set(f.key, event.target.value)}
          maxLength={f.type === 'date' ? undefined : 8000}
        />
      )}
    </div>
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="business-dialog">
        <DialogHeader>
          <DialogTitle>
            {newProjectContact ? '新增项目联系人' : (readOnly ? '查看' : record ? '编辑' : '新增') + def.label}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {def.label}详情
          </DialogDescription>
        </DialogHeader>
        <div className="editor-body">
          <div className="editor-fields">
            {bindStaff && !readOnly && <StaffAccountPicker value={feishuUser} onChange={setFeishuUser} />}
            {newProjectContact && <div className="editor-field">
              <Label htmlFor="edit-project-contact-name">联系人姓名<span className="required-mark"> *</span></Label>
              <Input id="edit-project-contact-name" maxLength={100} value={contactName}
                onChange={(event) => setContactName(event.target.value)} />
            </div>}
            {newProjectContact && phoneField}
            {def.fields
              .filter(
                (f) =>
                  !f.secondary && !(f.key in fixed) && !(f.readOnly && !record) &&
                  !(bindStaff && f.key === '姓名') && !(newProjectContact && f.key === '联系人'),
              )
              .flatMap((f) => f.key === '联系人' && entity === 'contactRelations' ? [render(f), phoneField] : [render(f)])}
          </div>
          {def.fields.some((f) => f.secondary) && (
            <details className="secondary-details">
              <summary>更多信息</summary>
              <div className="editor-fields">
                {def.fields.filter((f) => f.secondary).map(render)}
              </div>
            </details>
          )}
        </div>
        {error && (
          <p role="alert" className="inline-error">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            {readOnly ? '关闭' : '取消'}
          </Button>
          {!readOnly && (
            <Button
              onClick={submit}
              disabled={busy || !metadata.writesEnabled || !staffReady}
            >
              {busy ? (
                <LoaderCircle className="spin" size={15} />
              ) : (
                <Plus size={15} />
              )}
              保存资料
            </Button>
          )}
        </DialogFooter>
        {!readOnly && !metadata.writesEnabled && (
          <p className="muted small-text">
            保存暂未开放，当前可先查看和核对资料。
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
