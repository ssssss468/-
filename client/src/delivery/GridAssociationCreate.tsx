import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  GridCreatedRecord,
  GridCreateOptions,
  GridProjectAddressResolution,
} from '@shared/grid-association-create';
import { canReplaceGridCreationRequest } from '@shared/grid-creation-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/lib/api-error';
import SubsystemCreateDialog from './legacy/pages/subsystems/SubsystemCreateDialog';

interface Props {
  ticketId: string;
  revision: number;
  kind: 'project' | 'subsystem';
  projectRecordId?: string;
  serviceAddress?: string;
  gridScoped?: boolean;
  onCreated: (record: GridCreatedRecord) => void;
  onCancel: () => void;
}
interface PendingCreation {
  requestId: string;
  name: string;
  address: string;
  owner: '我方网格负责' | '服务商负责';
  provider: string;
  person: string;
  softwareType?: string;
  solutionTags?: string[];
  remark: string;
}

function readPending(key: string): PendingCreation | null {
  try {
    const raw = sessionStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) as PendingCreation : null;
    return parsed && typeof parsed.requestId === 'string' && typeof parsed.name === 'string' ? parsed : null;
  } catch { return null; }
}

export function GridAssociationCreate(props: Props) {
  return props.kind === 'subsystem' ? <GridSubsystemCreate {...props} /> : <GridProjectCreate {...props} />;
}

function countOrNull(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function GridSubsystemCreate({ ticketId, revision, projectRecordId = '', onCreated, onCancel }: Props) {
  const storageKey = `ais-grid-creation:${ticketId}:subsystem:${projectRecordId}`;
  const [legacy, setLegacy] = useState(() => readPending(storageKey));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [replaceable, setReplaceable] = useState(false);
  const submitting = useRef(false);
  const recover = async () => {
    if (!legacy || submitting.current) return;
    submitting.current = true;
    setBusy(true); setMessage('');
    try {
      const result = (await http.post<GridCreatedRecord>(
        `/api/delivery-migrated/project-association/${ticketId}/create-subsystem`, {
          requestId: legacy.requestId, revision, projectRecordId, name: legacy.name,
          softwareType: legacy.softwareType, solutionTags: legacy.solutionTags, remark: legacy.remark || '',
        },
      )).data;
      try { sessionStorage.removeItem(storageKey); } catch {}
      onCreated(result);
    } catch (error) {
      setReplaceable(canReplaceGridCreationRequest(error));
      setMessage(getApiErrorMessage(error));
    } finally { submitting.current = false; setBusy(false); }
  };
  if (legacy) return <section className="space-y-4 rounded-md border p-4" aria-label="恢复旧子系统创建请求">
    <h2 className="font-medium">恢复旧请求</h2>
    <p>{legacy.name} · {legacy.softwareType}</p>
    <p className="text-sm text-muted-foreground">旧版创建请求已保留，请先恢复并核对结果，再选择本单关联。</p>
    {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
    <div className="flex gap-2">
      <Button disabled={busy} onClick={() => void recover()}>{busy ? '正在恢复…' : '恢复旧请求并选择'}</Button>
      {replaceable && <Button variant="outline" onClick={() => {
        try { sessionStorage.removeItem(storageKey); setLegacy(null); }
        catch { setMessage('浏览器无法更新暂存请求，请恢复存储后重试'); }
      }}>使用新版表单</Button>}
      <Button variant="outline" disabled={busy} onClick={onCancel}>关闭并保留请求</Button>
    </div>
  </section>;
  return <SubsystemCreateDialog open onOpenChange={open => { if (!open) onCancel(); }}
    taskContext={{ ticketId, revision, projectId: projectRecordId }}
    onCreated={result => onCreated({
      id: `base:${result.record.id}`, recordId: result.record.id, name: result.number, number: result.number,
      softwareSystem: String(result.record.values['软件系统'] ?? ''),
      softwareType: String(result.record.values['软件类型'] ?? ''),
      parkcode: String(result.record.values['业务系统parkcode'] ?? '') || null,
      channelCount: countOrNull(result.record.values['通道数']),
      parkingSpaceCount: countOrNull(result.record.values['车位数']),
    })} />;
}

function GridProjectCreate({ ticketId, revision, projectRecordId, serviceAddress, gridScoped = true, onCreated, onCancel }: Props) {
  const storageKey = `ais-grid-creation:${ticketId}:project:${projectRecordId || ''}`;
  const [restored] = useState(() => readPending(storageKey));
  const [requestId, setRequestId] = useState(() => restored?.requestId || crypto.randomUUID());
  const [name, setName] = useState(restored?.name || '');
  const [address, setAddress] = useState(restored?.address || serviceAddress || '');
  const [owner, setOwner] = useState<'我方网格负责' | '服务商负责'>(restored?.owner || '我方网格负责');
  const [provider, setProvider] = useState(restored?.provider || '');
  const [person, setPerson] = useState(restored?.person || '');
  const [remark, setRemark] = useState(restored?.remark || '');
  const [busy, setBusy] = useState(false);
  const [attempted, setAttempted] = useState(Boolean(restored));
  const [message, setMessage] = useState('');
  const [debouncedAddress, setDebouncedAddress] = useState(() => (restored?.address || serviceAddress || '').trim());
  const submitting = useRef(false);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedAddress(address.trim()), 650);
    return () => clearTimeout(timer);
  }, [address]);
  const options = useQuery({
    queryKey: ['grid-association-create-options', ticketId, 'project'],
    queryFn: async () => (await http.get<GridCreateOptions>(`/api/delivery-migrated/project-association/${ticketId}/create-options?kind=project`)).data,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const location = useQuery({
    queryKey: ['grid-association-address', ticketId, debouncedAddress],
    queryFn: async () => (await http.get<GridProjectAddressResolution>(
      `/api/delivery-migrated/project-association/${ticketId}/resolve-project-address`,
      { params: { address: debouncedAddress } },
    )).data,
    enabled: debouncedAddress.length >= 5,
    staleTime: 60_000,
    retry: false,
  });
  const current = debouncedAddress === address.trim() && location.data?.address === address.trim();
  const locationReady = current && Boolean(location.data?.inGrid) && !location.isError;
  const dealer = owner === '服务商负责';
  const valid = Boolean(name.trim() && locationReady && (!dealer || (provider && person)));
  const addressResult = (): string => {
    if (address.trim().length < 5) return '请补全城市、区县、街道门牌或具体项目地点';
    if (debouncedAddress !== address.trim() || location.isFetching) return '正在识别地址与网格';
    if (location.isError) return getApiErrorMessage(location.error, '地址识别失败，请稍后重试');
    if (current && location.data) {
      const region = [location.data.province, location.data.city, location.data.district, location.data.town]
        .filter(Boolean).join(' / ');
      return [
        region,
        location.data.gridName || location.data.issue || '',
        location.data.inGrid ? '' : '（不在本人负责网格内）',
      ].filter(Boolean).join(' · ');
    }
    return '省市区与服务网格根据地址自动识别';
  };
  const save = async () => {
    if (submitting.current) return;
    if (!name.trim() || address.trim().length < 5) {
      setMessage('请填写项目名称和详细地址');
      return;
    }
    if (!locationReady) {
      setMessage(current && location.data && !location.data.inGrid
        ? (gridScoped ? '新项目地址必须属于本人负责的网格' : '请确认地址可识别到已配置的服务网格')
        : '请等待地址识别完成并确认服务网格');
      return;
    }
    if (dealer && (!provider || !person)) {
      setMessage('请选择负责售后的经销商和售后接单负责人');
      return;
    }
    submitting.current = true;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({
        requestId, name, address, owner, provider, person, remark,
      } satisfies PendingCreation));
    } catch {
      submitting.current = false;
      setMessage('浏览器无法保留创建请求，请恢复存储后重试。本次尚未发送创建请求。');
      return;
    }
    setBusy(true);
    setAttempted(true);
    setMessage('');
    try {
      const body = {
        requestId, revision,
        values: { 项目名称: name, 详细地址: address, 接单责任归属: owner, 售后负责经销商: provider ? [provider] : [],
          项目指定接单负责人: person ? [person] : [], 备注: remark },
      };
      const saved = (await http.post<GridCreatedRecord>(
        `/api/delivery-migrated/project-association/${ticketId}/create-project`, body,
      )).data;
      sessionStorage.removeItem(storageKey);
      onCreated(saved);
    } catch (error) {
      if (canReplaceGridCreationRequest(error)) {
        sessionStorage.removeItem(storageKey);
        setAttempted(false);
        setRequestId(crypto.randomUUID());
      }
      setMessage(getApiErrorMessage(error) + '。请保留当前表单重试；已经创建的正式档案不会因未关联而删除。');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const locked = busy || attempted;
  return <Dialog open onOpenChange={open => { if (!open && !busy) onCancel(); }}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>新建正式项目</DialogTitle>
        <DialogDescription>与项目列表新建项目一致，创建后自动选中正式档案，提交时保存工单关联。</DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        {options.isError && <div role="alert" className="space-y-2 text-sm">
          <p>{getApiErrorMessage(options.error)}</p>
          <Button variant="outline" onClick={() => void options.refetch()}>重试读取创建资料</Button>
        </div>}
        <div className="space-y-1">
          <Label htmlFor="grid-create-name">项目名称<span className="text-destructive"> *</span></Label>
          <Input id="grid-create-name" value={name} maxLength={200} disabled={locked} placeholder="填写项目名称" onChange={event => setName(event.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="grid-create-address">详细地址<span className="text-destructive"> *</span></Label>
          <Textarea id="grid-create-address" rows={2} value={address} maxLength={200} disabled={locked}
            placeholder="填写城市、区县、镇街及门牌号或具体项目地点" onChange={event => setAddress(event.target.value)} />
          <p aria-live="polite" className={`text-xs ${location.isError || (current && location.data && !location.data.inGrid) ? 'text-destructive' : 'text-muted-foreground'}`}>
            {addressResult()}
          </p>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">售后责任归属<span className="text-destructive"> *</span></legend>
          <RadioGroup value={owner} aria-label="售后责任归属" className="flex flex-wrap gap-4" disabled={locked}
            onValueChange={value => {
              if (value !== '我方网格负责' && value !== '服务商负责') return;
              setOwner(value);
              setProvider('');
              setPerson('');
            }}>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="我方网格负责" id="grid-create-owner-hq" disabled={locked} />
              <Label htmlFor="grid-create-owner-hq">总部</Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="服务商负责" id="grid-create-owner-dealer" disabled={locked} />
              <Label htmlFor="grid-create-owner-dealer">经销商</Label>
            </div>
          </RadioGroup>
        </fieldset>
        {dealer ? <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="grid-create-provider">经销商<span className="text-destructive"> *</span></Label>
            <Select value={provider || undefined} disabled={locked || !options.data}
              onValueChange={value => { setProvider(value); setPerson(''); }}>
              <SelectTrigger id="grid-create-provider" aria-label="经销商">
                <SelectValue placeholder="选择售后经销商" />
              </SelectTrigger>
              <SelectContent>
                {options.data?.providers.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="grid-create-dealer-person">售后接单负责人<span className="text-destructive"> *</span></Label>
            <Select value={person || undefined} disabled={locked || !options.data || !provider} onValueChange={setPerson}>
              <SelectTrigger id="grid-create-dealer-person" aria-label="售后接单负责人">
                <SelectValue placeholder="选择经销商售后接单负责人" />
              </SelectTrigger>
              <SelectContent>
                {options.data?.staff.filter(item => item.providerIds.includes(provider))
                  .map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div> : <div className="space-y-1">
          <Label htmlFor="grid-create-person">项目指定接单人（选填）</Label>
          <Select value={person || undefined} disabled={locked || !options.data} onValueChange={setPerson}>
            <SelectTrigger id="grid-create-person" aria-label="项目指定接单人">
              <SelectValue placeholder="跟随默认负责人" />
            </SelectTrigger>
            <SelectContent>
              {options.data?.staff.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>}
        <details className="rounded-md border p-3">
          <summary className="cursor-pointer text-sm font-medium">备注</summary>
          <Textarea aria-label="项目备注" rows={2} className="mt-2" value={remark} maxLength={2000} disabled={locked} onChange={event => setRemark(event.target.value)} />
        </details>
        {attempted && !busy && <p className="text-xs text-muted-foreground">已发起创建，请求及表单已保留，关闭或刷新后会继续恢复同一次请求。可用相同内容重试恢复结果；如需改资料，请先核实本次创建结果。</p>}
        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={busy}>{attempted ? '关闭并保留已创建档案' : '取消'}</Button>
        <Button onClick={() => void save()} disabled={busy || !valid}>
          {busy ? '正在创建…' : attempted ? '重试并恢复创建结果' : '创建并选择'}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
