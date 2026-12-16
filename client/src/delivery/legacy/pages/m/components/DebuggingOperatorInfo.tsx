import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { toast } from 'sonner';
import type { DebuggingDocument } from '@shared/delivery-source/debugging-execution';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';

interface Props {
  ticketId: string;
  document: DebuggingDocument;
  canEdit: boolean;
  disabled: boolean;
  onSaved: (document: DebuggingDocument) => void;
  onDirtyChange: (dirty: boolean) => void;
  onSavingChange: (saving: boolean) => void;
  reload: () => Promise<DebuggingDocument | null>;
}

export default function DebuggingOperatorInfo({
  ticketId,
  document,
  canEdit,
  disabled,
  onSaved,
  onDirtyChange,
  onSavingChange,
  reload,
}: Props) {
  const cache = useQueryClient();
  const savedValue = document.fields.values.operatorInfo ?? '';
  const [value, setValue] = useState(savedValue);
  const editRevision = useRef<number | null>(null);
  const dirty = value !== savedValue;
  useEffect(() => {
    if (!dirty) {
      editRevision.current = null;
      setValue(savedValue);
    }
  }, [dirty, savedValue]);
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);
  const save = useMutation({
    mutationFn: async () =>
      (
        await http.put<DebuggingDocument>(
          '/api/delivery-migrated/debugging/tickets/' + ticketId + '/operator-info',
          { revision: editRevision.current ?? document.revision, value: value.trim() },
        )
      ).data,
    onSuccess: async saved => {
      editRevision.current = null;
      setValue(saved.fields.values.operatorInfo ?? '');
      onSaved(saved);
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['ticket', ticketId] }),
        cache.invalidateQueries({ queryKey: ['delivery-fields', ticketId] }),
        cache.invalidateQueries({ queryKey: ['provider-assignment', ticketId] }),
        cache.invalidateQueries({ queryKey: ['provider-assignment-details', ticketId] }),
        cache.invalidateQueries({ queryKey: ['association-ticket', ticketId] }),
        cache.invalidateQueries({ queryKey: ['m-ticket', ticketId] }),
        cache.invalidateQueries({ queryKey: ['m-delivery-list'] }),
        cache.invalidateQueries({ queryKey: ['m-tickets'] }),
        cache.invalidateQueries({ queryKey: ['my-work'] }),
        cache.invalidateQueries({ queryKey: ['tickets'] }),
      ]);
      toast.success('运营方/管理方已保存');
    },
    onError: error => toast.error(getErrorMessage(error, '运营方/管理方保存失败，请重试')),
  });
  useEffect(() => {
    onSavingChange(save.isPending);
    return () => onSavingChange(false);
  }, [onSavingChange, save.isPending]);

  return (
    <section aria-label="运营方/管理方" className="space-y-2 rounded-lg border p-3">
      <div>
        <h3 className="text-sm font-medium">运营方/管理方</h3>
        <p className="text-xs text-muted-foreground">由当前调试服务商填写</p>
      </div>
      {canEdit ? (
        <div className="space-y-2">
          <label className="block space-y-2 text-sm">
            运营方/管理方
            <Input
              value={value}
              maxLength={2000}
              placeholder="请填写运营方/管理方"
              disabled={disabled || save.isPending}
              onChange={event => {
                editRevision.current ??= document.revision;
                setValue(event.target.value);
                if (save.isError) save.reset();
              }}
            />
          </label>
          {dirty && <p role="status">运营方/管理方尚未保存</p>}
          {save.isError && (
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(save.error, '运营方/管理方保存失败，请重试')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              className="min-h-11"
              disabled={!dirty || disabled || save.isPending}
              onClick={() => save.mutate()}
            >
              {save.isPending ? '正在保存…' : '保存运营方'}
            </Button>
            {dirty && (
              <Button
                className="min-h-11"
                variant="outline"
                disabled={save.isPending}
                onClick={() => {
                  editRevision.current = null;
                  setValue(savedValue);
                  save.reset();
                }}
              >
                取消修改
              </Button>
            )}
            {save.isError && (
              <Button
                className="min-h-11"
                variant="outline"
                disabled={save.isPending}
                onClick={async () => {
                  const latest = await reload();
                  if (latest) {
                    editRevision.current = null;
                    setValue(latest.fields.values.operatorInfo ?? '');
                    save.reset();
                  }
                }}
              >
                重新载入已保存资料
              </Button>
            )}
          </div>
        </div>
      ) : (
        <p className="whitespace-pre-wrap break-words text-sm">{savedValue || '待调试服务商填写'}</p>
      )}
    </section>
  );
}
