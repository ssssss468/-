import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { GridCreatedRecord, GridCreateOptions } from '@shared/grid-association-create';
import { canReplaceGridCreationRequest } from '@shared/grid-creation-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/lib/api-error';
import SubsystemCreateDialog from './legacy/pages/subsystems/SubsystemCreateDialog';

interface Props {
  ticketId: string;
  revision: number;
  kind: 'project' | 'subsystem';
  projectRecordId?: string;
  serviceAddress?: string;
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
    })} />;
}

function GridProjectCreate({ ticketId, revision, projectRecordId, serviceAddress, onCreated, onCancel }: Props) {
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
  const submitting = useRef(false);
  const options = useQuery({
    queryKey: ['grid-association-create-options', ticketId, 'project'],
    queryFn: async () => (await http.get<GridCreateOptions>(`/api/delivery-migrated/project-association/${ticketId}/create-options?kind=project`)).data,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const inputClass = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';
  const save = async () => {
    if (submitting.current) return;
    if (!name.trim() || !address.trim()) {
      setMessage('请填写项目名称和详细地址');
      return;
    }
    if (owner === '服务商负责' && (!provider || !person)) {
      setMessage('请选择负责售后的经销商和接单负责人');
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
        <DialogDescription>创建后自动选中正式档案，提交时保存工单关联。</DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        {options.isError && <div role="alert" className="space-y-2 text-sm">
          <p>{getApiErrorMessage(options.error)}</p>
          <Button variant="outline" onClick={() => void options.refetch()}>重试读取创建资料</Button>
        </div>}
        <div className="space-y-1">
          <Label htmlFor="grid-create-name">项目名称 *</Label>
          <Input id="grid-create-name" value={name} maxLength={200} disabled={locked} onChange={event => setName(event.target.value)} />
        </div>
        <div className="space-y-1"><Label htmlFor="grid-create-address">详细地址 *</Label>
          <Textarea id="grid-create-address" value={address} maxLength={200} disabled={locked} onChange={event => setAddress(event.target.value)} />
          <p className="text-xs text-muted-foreground">保存时自动识别地址与网格，仅允许本单网格范围。</p>
        </div>
        <div className="space-y-1"><Label htmlFor="grid-create-owner">售后责任归属 *</Label>
          <select id="grid-create-owner" className={inputClass} value={owner} disabled={locked} onChange={event => {
            setOwner(event.target.value as typeof owner); setProvider(''); setPerson('');
          }}><option value="我方网格负责">总部负责</option><option value="服务商负责">经销商负责</option></select>
        </div>
        {owner === '服务商负责' && <div className="space-y-1"><Label htmlFor="grid-create-provider">负责售后的经销商 *</Label>
          <select id="grid-create-provider" className={inputClass} value={provider} disabled={locked || !options.data} onChange={event => {
            setProvider(event.target.value); setPerson('');
          }}><option value="">请选择经销商</option>{options.data?.providers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        </div>}
        <div className="space-y-1"><Label htmlFor="grid-create-person">项目指定接单负责人{owner === '服务商负责' ? ' *' : '（选填）'}</Label>
          <select id="grid-create-person" className={inputClass} value={person} disabled={locked || !options.data} onChange={event => setPerson(event.target.value)}>
            <option value="">跟随默认负责人</option>{options.data?.staff.filter(item => owner !== '服务商负责' || item.providerIds.includes(provider))
              .map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
        <div className="space-y-1"><Label htmlFor="grid-create-remark">备注（选填）</Label>
          <Textarea id="grid-create-remark" value={remark} maxLength={2000} disabled={locked} onChange={event => setRemark(event.target.value)} />
        </div>
        {attempted && !busy && <p className="text-xs text-muted-foreground">已发起创建，请求及表单已保留，关闭或刷新后会继续恢复同一次请求。可用相同内容重试恢复结果；如需改资料，请先核实本次创建结果。</p>}
        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={busy}>{attempted ? '关闭并保留已创建档案' : '取消'}</Button>
        <Button onClick={() => void save()} disabled={busy || !options.data}>
          {busy ? '正在创建…' : attempted ? '重试并恢复创建结果' : '创建并选择'}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
