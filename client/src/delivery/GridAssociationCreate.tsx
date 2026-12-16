import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { GridCreatedRecord, GridCreateOptions } from '@shared/grid-association-create';
import { canReplaceGridCreationRequest } from '@shared/grid-creation-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { getApiErrorMessage } from '@/lib/api-error';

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
  softwareType: string;
  solutionTags: string[];
  remark: string;
}

function readPending(key: string): PendingCreation | null {
  try {
    const raw = sessionStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) as PendingCreation : null;
    return parsed && typeof parsed.requestId === 'string' && typeof parsed.name === 'string' &&
      Array.isArray(parsed.solutionTags) ? parsed : null;
  } catch { return null; }
}

export function GridAssociationCreate({ ticketId, revision, kind, projectRecordId, serviceAddress, onCreated, onCancel }: Props) {
  const storageKey = `ais-grid-creation:${ticketId}:${kind}:${projectRecordId || ''}`;
  const [restored] = useState(() => readPending(storageKey));
  const [requestId, setRequestId] = useState(() => restored?.requestId || crypto.randomUUID());
  const [name, setName] = useState(restored?.name || '');
  const [address, setAddress] = useState(restored?.address || serviceAddress || '');
  const [owner, setOwner] = useState<'我方网格负责' | '服务商负责'>(restored?.owner || '我方网格负责');
  const [provider, setProvider] = useState(restored?.provider || '');
  const [person, setPerson] = useState(restored?.person || '');
  const [softwareType, setSoftwareType] = useState(restored?.softwareType || '');
  const [solutionTags, setSolutionTags] = useState<string[]>(restored?.solutionTags || []);
  const [remark, setRemark] = useState(restored?.remark || '');
  const [busy, setBusy] = useState(false);
  const [attempted, setAttempted] = useState(Boolean(restored));
  const [message, setMessage] = useState('');
  const submitting = useRef(false);
  const options = useQuery({
    queryKey: ['grid-association-create-options', ticketId, kind],
    queryFn: async () => (await http.get<GridCreateOptions>(`/api/delivery-migrated/project-association/${ticketId}/create-options?kind=${kind}`)).data,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const inputClass = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';
  const save = async () => {
    if (submitting.current) return;
    if (!name.trim() || (kind === 'project' ? !address.trim() : !softwareType.trim())) {
      setMessage(kind === 'project' ? '请填写项目名称和详细地址' : '请填写子系统名称和软件类型');
      return;
    }
    if (kind === 'project' && owner === '服务商负责' && (!provider || !person)) {
      setMessage('请选择负责售后的经销商和接单负责人');
      return;
    }
    if (kind === 'subsystem' && !solutionTags.length) {
      setMessage('请选择解决方案标签');
      return;
    }
    submitting.current = true;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({
        requestId, name, address, owner, provider, person, softwareType, solutionTags, remark,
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
      const body = kind === 'project' ? {
        requestId, revision,
        values: { 项目名称: name, 详细地址: address, 接单责任归属: owner, 售后负责经销商: provider ? [provider] : [],
          项目指定接单负责人: person ? [person] : [], 备注: remark },
      } : { requestId, revision, projectRecordId, name, softwareType, solutionTags, remark };
      const saved = (await http.post<GridCreatedRecord>(
        `/api/delivery-migrated/project-association/${ticketId}/create-${kind}`, body,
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
  return <section className="space-y-4 rounded-md border p-4" aria-label={kind === 'project' ? '新建正式项目' : '新建正式子系统'}>
    <h2 className="font-medium">{kind === 'project' ? '新建正式项目' : '新建正式子系统'}</h2>
    <p className="text-sm text-muted-foreground">创建后选中正式档案，继续保存工单关联。创建档案与保存关联分别完成。</p>
    {options.isError && <div role="alert" className="space-y-2 text-sm">
      <p>{getApiErrorMessage(options.error)}</p>
      <Button variant="outline" onClick={() => void options.refetch()}>重试读取创建资料</Button>
    </div>}
    <div className="space-y-1">
      <Label htmlFor="grid-create-name">{kind === 'project' ? '项目名称' : '子系统名称'} *</Label>
      <Input id="grid-create-name" value={name} maxLength={200} disabled={locked} onChange={event => setName(event.target.value)} />
    </div>
    {kind === 'project' ? <>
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
    </> : <>
      <div className="space-y-1"><Label htmlFor="grid-create-software">软件类型 *</Label>
        <Input id="grid-create-software" value={softwareType} maxLength={100} disabled={locked} onChange={event => setSoftwareType(event.target.value)} />
      </div>
      <fieldset className="space-y-2" disabled={locked || !options.data}><legend className="text-sm font-medium">解决方案标签 *</legend>
        <div className="flex flex-wrap gap-3">{options.data?.solutionOptions.map(option => <label key={option} className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={solutionTags.includes(option)} onChange={event => setSolutionTags(previous =>
            event.target.checked ? [...previous, option] : previous.filter(value => value !== option))} />{option}
        </label>)}</div>
      </fieldset>
      <p className="text-sm text-muted-foreground">ParkCode与授权有效期由正式来源取得，新建时保持空值。</p>
    </>}
    <div className="space-y-1"><Label htmlFor="grid-create-remark">备注（选填）</Label>
      <Textarea id="grid-create-remark" value={remark} maxLength={2000} disabled={locked} onChange={event => setRemark(event.target.value)} />
    </div>
    {attempted && !busy && <p className="text-xs text-muted-foreground">已发起创建，请求及表单已保留，关闭或刷新后会继续恢复同一次请求。可用相同内容重试恢复结果；如需改资料，请先核实本次创建结果。</p>}
    {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
    <div className="flex flex-wrap gap-2"><Button onClick={() => void save()} disabled={busy || !options.data || (kind === 'subsystem' && !projectRecordId)}>
      {busy ? '正在创建…' : attempted ? '重试并恢复创建结果' : '创建并选择'}</Button>
      <Button variant="outline" onClick={onCancel} disabled={busy}>{attempted ? '关闭并保留已创建档案' : '取消'}</Button></div>
  </section>;
}
