import { useEffect, useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronDown, LoaderCircle, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getApiErrorMessage } from '@/lib/api-error';
import type {
  ArchivePickerItem,
  ArchivePickerKind,
  ArchivePickerList,
} from '@shared/delivery-source/archive-options';

const ENDPOINT = '/api/delivery-migrated/delivery-archives';
const KIND_LABELS: Record<ArchivePickerKind, string> = {
  parties: '运营/使用方',
  contacts: '联系人',
};
const BACKEND_LABELS: Record<ArchivePickerKind, string> = {
  parties: '使用/运营方',
  contacts: '联系人',
};

interface DeliveryArchivePickerProps {
  kind: ArchivePickerKind;
  value: string;
  ariaLabel: string;
  placeholder?: string;
  disabled?: boolean;
  onSelect: (item: ArchivePickerItem) => void;
}

export default function DeliveryArchivePicker({
  kind,
  value,
  ariaLabel,
  placeholder,
  disabled = false,
  onSelect,
}: DeliveryArchivePickerProps) {
  const cache = useQueryClient();
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newCreditCode, setNewCreditCode] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newStatus, setNewStatus] = useState<'有效' | '停用'>('有效');
  const [newNote, setNewNote] = useState('');
  const [createError, setCreateError] = useState('');
  const [saving, setSaving] = useState(false);
  const label = KIND_LABELS[kind];

  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const options = useQuery({
    queryKey: ['delivery-archive-options', kind, term],
    queryFn: async () => {
      const response = await http.get<ArchivePickerList>(`${ENDPOINT}/${kind}`, {
        params: { search: term },
      });
      if (response.status === 403) {
        throw Object.assign(new Error('没有权限读取档案'), { response });
      }
      return response.data.items;
    },
    enabled: open && !disabled,
    retry: false,
    staleTime: 30_000,
  });

  const select = (item: ArchivePickerItem): void => {
    onSelect(item);
    setOpen(false);
  };

  const openCreate = (): void => {
    setNewName(search.trim());
    setNewPhone('');
    setNewCreditCode('');
    setNewAddress('');
    setNewStatus('有效');
    setNewNote('');
    setCreateError('');
    setOpen(false);
    setDialogOpen(true);
  };

  const submitNew = async (): Promise<void> => {
    const name = newName.trim();
    const phone = newPhone.trim();
    const creditCode = newCreditCode.trim();
    const address = newAddress.trim();
    const note = newNote.trim();
    if (!name) {
      setCreateError(kind === 'contacts' ? '请填写联系人姓名' : '请填写运营/使用方名称');
      return;
    }
    if (kind === 'contacts' && !phone) {
      setCreateError('请填写联系电话');
      return;
    }
    setSaving(true);
    setCreateError('');
    try {
      const body = kind === 'contacts'
        ? { name, phone }
        : { name, creditCode, address, status: newStatus, note };
      const response = await http.post<ArchivePickerItem>(`${ENDPOINT}/${kind}`, body);
      if (response.status === 403) {
        throw Object.assign(new Error('没有权限新建档案'), { response });
      }
      const created = response.data;
      await cache.invalidateQueries({ queryKey: ['delivery-archive-options', kind] });
      toast.success(`已新建${label}：${created.name}`);
      onSelect(created);
      setDialogOpen(false);
      setOpen(false);
    } catch (error) {
      setCreateError(getApiErrorMessage(error, `新建${label}失败，请重试`));
    } finally {
      setSaving(false);
    }
  };

  const items = options.data ?? [];

  return (
    <div className="min-w-0">
      <Popover
        open={open}
        onOpenChange={(next: boolean) => {
          if (disabled) return;
          setOpen(next);
          if (!next) {
            setSearch('');
            setTerm('');
          }
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            aria-label={ariaLabel}
            aria-expanded={open}
            disabled={disabled}
            className="h-auto min-h-11 w-full min-w-0 justify-between whitespace-normal text-left font-normal sm:min-h-9"
          >
            <span
              className={`min-w-0 [overflow-wrap:anywhere] ${value ? '' : 'text-muted-foreground'}`}
            >
              {value || placeholder || `请选择${label}`}
            </span>
            <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] space-y-2 p-3"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label={`搜索${label}`}
              className="pl-8"
              value={search}
              placeholder={kind === 'contacts' ? '输入姓名或电话搜索' : '输入名称搜索'}
              onChange={(event) => setSearch(event.target.value)}
              autoFocus
            />
          </div>
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {options.isFetching && (
              <p className="flex items-center gap-2 px-2 py-3 text-sm text-muted-foreground">
                <LoaderCircle className="h-4 w-4 animate-spin" />
                正在查找
              </p>
            )}
            {options.isError && (
              <p role="alert" className="px-2 py-3 text-sm text-destructive">
                {getApiErrorMessage(options.error, `读取${label}失败`)}
              </p>
            )}
            {!options.isFetching && !options.isError && items.length === 0 && (
              <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                未找到匹配的{label}，可点击「新建{label}」。
              </p>
            )}
            {items.map((item: ArchivePickerItem) => {
              const detail = kind === 'contacts' ? item.phone : item.address;
              return (
                <Button
                  key={item.id}
                  type="button"
                  variant="ghost"
                  className="h-auto min-h-11 w-full min-w-0 justify-start whitespace-normal px-2 py-2 text-left font-normal"
                  onClick={() => select(item)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block [overflow-wrap:anywhere]">{item.name}</span>
                    {detail ? (
                      <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        {detail}
                      </span>
                    ) : null}
                  </span>
                  {value === item.name && (
                    <Check className="h-4 w-4 shrink-0 text-primary" />
                  )}
                </Button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`新建${label}`}
          disabled={disabled}
          onClick={openCreate}
        >
          <Plus className="h-4 w-4" />
          新建{label}
        </Button>
        <span className="text-xs text-muted-foreground">
          可创建，创建后回填到后台【{BACKEND_LABELS[kind]}】列表，并自动选中
        </span>
      </div>
      <Dialog
        open={dialogOpen}
        onOpenChange={(next: boolean) => {
          if (!saving) setDialogOpen(next);
        }}
      >
        <DialogContent className="max-h-[90vh] sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>新建{label}</DialogTitle>
          </DialogHeader>
          <div className={kind === 'parties' ? 'grid gap-4 sm:grid-cols-2' : 'space-y-4'}>
            <div className="space-y-2">
              <Label htmlFor={`${inputId}-name`}>
                {kind === 'contacts' ? '姓名' : '主体名称'} *
              </Label>
              <Input
                id={`${inputId}-name`}
                value={newName}
                maxLength={100}
                disabled={saving}
                onChange={(event) => {
                  setNewName(event.target.value);
                  setCreateError('');
                }}
              />
            </div>
            {kind === 'parties' && (
              <>
                <div className="space-y-2">
                  <Label htmlFor={`${inputId}-credit-code`}>统一社会信用代码</Label>
                  <Input
                    id={`${inputId}-credit-code`}
                    value={newCreditCode}
                    maxLength={100}
                    disabled={saving}
                    onChange={(event) => setNewCreditCode(event.target.value)}
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor={`${inputId}-address`}>地址</Label>
                  <Textarea
                    id={`${inputId}-address`}
                    value={newAddress}
                    maxLength={500}
                    disabled={saving}
                    onChange={(event) => setNewAddress(event.target.value)}
                    rows={3}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`${inputId}-status`}>状态 *</Label>
                  <Select
                    value={newStatus}
                    onValueChange={(value: '有效' | '停用') => setNewStatus(value)}
                    disabled={saving}
                  >
                    <SelectTrigger id={`${inputId}-status`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="有效">有效</SelectItem>
                      <SelectItem value="停用">停用</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor={`${inputId}-note`}>备注</Label>
                  <Textarea
                    id={`${inputId}-note`}
                    value={newNote}
                    maxLength={8000}
                    disabled={saving}
                    onChange={(event) => setNewNote(event.target.value)}
                    rows={3}
                  />
                </div>
              </>
            )}
            {kind === 'contacts' && (
              <>
                <div className="space-y-2">
                  <Label htmlFor={`${inputId}-phone`}>联系电话 *</Label>
                  <Input
                    id={`${inputId}-phone`}
                    type="tel"
                    value={newPhone}
                    maxLength={40}
                    placeholder="选择后自动回填联系方式"
                    disabled={saving}
                    onChange={(event) => {
                      setNewPhone(event.target.value);
                      setCreateError('');
                    }}
                  />
                </div>
              </>
            )}
            {createError && (
              <p role="alert" className="text-sm text-destructive">
                {createError}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={() => setDialogOpen(false)}
            >
              取消
            </Button>
            <Button type="button" disabled={saving} onClick={() => void submitNew()}>
              {saving ? '正在新建…' : '保存并选用'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
