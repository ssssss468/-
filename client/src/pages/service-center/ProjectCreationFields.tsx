import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useCurrentUserProfile } from '@lark-apaas/client-toolkit/hooks/useCurrentUserProfile';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import type { BusinessRecord, FieldValue } from '@shared/api.interface';
import { LinkPicker } from './LinkPicker';
import { useService } from './service-context';
import './project-creation.css';

interface ProjectCreationFieldsProps {
  values: Record<string, FieldValue>;
  setValues: Dispatch<SetStateAction<Record<string, FieldValue>>>;
  labels: Record<string, string[]>;
  setLabels: Dispatch<SetStateAction<Record<string, string[]>>>;
  onReady: (ready: boolean) => void;
  record?: BusinessRecord;
}
interface DealerPreference { id: string; name: string }
function readDealer(key: string): DealerPreference | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (value && typeof value === 'object' && 'id' in value && 'name' in value
      && typeof value.id === 'string' && /^rec[a-zA-Z0-9]+$/.test(value.id) && typeof value.name === 'string')
      return { id: value.id, name: value.name };
  } catch { /* Optional browser preference; never a source of business authorization. */ }
  return undefined;
}

export function ProjectCreationFields({ values, setValues, labels, setLabels, onReady, record }: ProjectCreationFieldsProps) {
  const { demo } = useService();
  const profile = useCurrentUserProfile();
  const preferenceKey = profile.user_id ? `aiservice:project-dealer:${profile.user_id}:${demo ? 'demo' : 'formal'}` : '';
  const address = String(values['详细地址'] ?? '').trim();
  const needsAddressMatch = !record || address !== String(record.values['详细地址'] ?? '').trim();
  const [debounced, setDebounced] = useState(address);
  const [touched, setTouched] = useState(false);
  const owner = String(values['接单责任归属'] ?? '');
  const dealer = owner === '服务商负责';
  const providerIds = values['售后负责经销商'];
  const providerId = Array.isArray(providerIds) ? providerIds[0] : '';
  const personIds = values['项目指定接单负责人'];
  const personId = Array.isArray(personIds) ? personIds[0] : '';
  const location = useQuery({
    queryKey: ['project-address', debounced, demo],
    queryFn: () => serviceCenter.resolveProjectAddress(debounced, demo),
    enabled: needsAddressMatch && debounced.length >= 5 && address === debounced,
    staleTime: 60_000,
    retry: false,
  });
  const provider = useQuery({
    queryKey: ['project-responsible-dealer', providerId, demo],
    queryFn: () => serviceCenter.get('providers', providerId),
    enabled: dealer && Boolean(providerId),
    retry: false,
  });
  const current = location.data?.address === address && address === debounced;
  const gridReady = !needsAddressMatch || (current && Boolean(location.data?.gridId) && !location.isError);
  const providerReady = !dealer || Boolean(provider.data && !provider.isError
    && provider.data.values['准入状态'] !== '暂停合作');
  const valid = Boolean(String(values['项目名称'] ?? '').trim() && gridReady
    && ['我方网格负责', '服务商负责'].includes(owner)
    && (!dealer || (providerId && personId && providerReady)));
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(address), 650);
    return () => clearTimeout(timer);
  }, [address]);
  useEffect(() => onReady(valid), [valid, onReady]);
  const set = (key: string, value: FieldValue): void => setValues((old) => ({ ...old, [key]: value }));
  const setOwner = (next: string): void => {
    const cached = next === '服务商负责' && preferenceKey ? readDealer(preferenceKey) : undefined;
    setValues((old) => ({ ...old, 接单责任归属: next, 售后负责经销商: cached ? [cached.id] : [], 项目指定接单负责人: [] }));
    setLabels((old) => ({ ...old, 售后负责经销商: cached ? [cached.name] : [], 项目指定接单负责人: [] }));
  };
  return (
    <div className="project-create-fields full-span">
      <div className="editor-field">
        <Label htmlFor="project-create-name">项目名称<span className="required-mark"> *</span></Label>
        <Input id="project-create-name" maxLength={200} value={String(values['项目名称'] ?? '')}
          onChange={(event) => set('项目名称', event.target.value)} placeholder="填写项目名称" />
      </div>
      <div className="editor-field">
        <Label htmlFor="project-create-address">详细地址{needsAddressMatch && <span className="required-mark"> *</span>}</Label>
        <Textarea id="project-create-address" rows={3} maxLength={200} value={String(values['详细地址'] ?? '')}
          onChange={(event) => set('详细地址', event.target.value)} onBlur={() => setTouched(true)}
          placeholder="填写城市、区县、镇街及门牌号或具体项目地点" aria-describedby="project-create-address-result" />
        <div id="project-create-address-result" className="project-address-result" aria-live="polite">
          {!needsAddressMatch ? <span>{record?.labels['所属服务网格']?.join('、') || '暂无服务网格'}</span>
            : location.isFetching ? <><Skeleton className="h-3 w-32" /><span>正在识别地址与网格</span></>
            : current && location.data ? <span className={location.data.issue ? 'inline-error' : ''}>
              {[location.data.province, location.data.city, location.data.district, location.data.town].filter(Boolean).join(' / ')}
              {' · '}{location.data.gridName || location.data.issue}
            </span>
              : location.isError && address === debounced ? <span className="inline-error">{getApiErrorMessage(location.error)}</span>
                : <span>{touched && address.length < 5 ? '请补全城市、区县、街道门牌或具体项目地点' : '省市区与服务网格根据地址自动识别'}</span>}
        </div>
      </div>
      <fieldset className="project-owner-field">
        <legend>售后责任归属<span className="required-mark"> *</span></legend>
        <RadioGroup value={owner} onValueChange={setOwner} className="project-owner-options" aria-label="售后责任归属">
          <label htmlFor="project-owner-headquarters" className={owner === '我方网格负责' ? 'selected' : ''}>
            <RadioGroupItem value="我方网格负责" id="project-owner-headquarters" />总部
          </label>
          <label htmlFor="project-owner-dealer" className={dealer ? 'selected' : ''}>
            <RadioGroupItem value="服务商负责" id="project-owner-dealer" />经销商
          </label>
        </RadioGroup>
      </fieldset>
      {owner === '我方网格负责' && <p className="project-auto-summary">服务商：艾科智泊 · 默认由项目服务网格分配接单负责人</p>}
      {record && owner === '我方网格负责' && <div className="editor-field">
        <Label>项目指定接单负责人</Label>
        <LinkPicker target="staff" label="选择项目指定接单负责人" value={personId ? [personId] : []}
          labels={labels['项目指定接单负责人']} scope={{ status: '在岗' }} onChange={(selected, names) => {
            set('项目指定接单负责人', selected);
            setLabels((old) => ({ ...old, 项目指定接单负责人: names }));
          }} />
      </div>}
      {dealer && <div className="project-dealer-fields">
        <div className="editor-field">
          <Label>经销商<span className="required-mark"> *</span></Label>
          <LinkPicker target="providers" label="选择售后经销商" value={providerId ? [providerId] : []}
            labels={labels['售后负责经销商']} onChange={(selected, names) => {
              setValues((old) => ({ ...old, 售后负责经销商: selected, 项目指定接单负责人: [] }));
              setLabels((old) => ({ ...old, 售后负责经销商: names, 项目指定接单负责人: [] }));
              if (preferenceKey && selected[0]) {
                try { localStorage.setItem(preferenceKey, JSON.stringify({ id: selected[0], name: names[0] })); }
                catch { /* Browser storage may be disabled; the selection still works. */ }
              }
            }} />
          {provider.isError && <p className="inline-error">经销商资料不可用：{getApiErrorMessage(provider.error)}
            <Button type="button" variant="ghost" size="sm" onClick={() => void provider.refetch()}>重试</Button></p>}
          {provider.data?.values['准入状态'] === '暂停合作' && <p className="inline-error">该经销商已暂停合作，请重新选择</p>}
        </div>
        <div className="editor-field">
          <Label>售后接单负责人<span className="required-mark"> *</span></Label>
          <LinkPicker target="staff" label="选择经销商售后接单负责人" value={personId ? [personId] : []}
            labels={labels['项目指定接单负责人']} disabled={!providerId || !providerReady}
            scope={{ providerId, status: '在岗' }} onChange={(selected, names) => {
              set('项目指定接单负责人', selected);
              setLabels((old) => ({ ...old, 项目指定接单负责人: names }));
            }} />
        </div>
      </div>}
      <details className="secondary-details">
        <summary>备注</summary>
        <Textarea aria-label="项目备注" maxLength={8000} rows={2} value={String(values['备注'] ?? '')}
          onChange={(event) => set('备注', event.target.value)} />
      </details>
      {record && <p className="project-auto-summary">项目状态：{String(record.values['项目状态'] || '—')}</p>}
    </div>
  );
}
