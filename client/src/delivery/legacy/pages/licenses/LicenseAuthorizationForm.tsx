import { useRef, useState } from 'react';
import { Alert, Button, Checkbox, Input } from 'antd';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { LicenseAttachment } from '@shared/delivery-source/license-attachments';
import { licenseAuthorizationError, licenseChannelKey } from '@shared/delivery-source/license-authorization';
import { licenseChannelsVisible } from '@shared/delivery-source/license.interface';
import { getErrorMessage } from '../../utils/api-error';
import LicenseFileUpload from './LicenseFileUpload';

export default function LicenseAuthorizationForm({
  detail,
  onSaved,
}: {
  detail: Record<string, unknown>;
  onSaved: () => void;
}) {
  const [files, setFiles] = useState<LicenseAttachment[]>([]);
  const [channelFiles, setChannelFiles] = useState<Record<string, LicenseAttachment[]>>({});
  const [explanation, setExplanation] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [uploads, setUploads] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(crypto.randomUUID());
  const applyType = Number(detail.apply_type_code);
  const softwareType = Number(detail.software_type_code);
  const platform = applyType === 2;
  const byChannel = licenseChannelsVisible(applyType, softwareType) &&
    (softwareType !== 11 || (Array.isArray(detail.channel_result) && detail.channel_result.length > 0));
  const channels = Array.isArray(detail.channel_result)
    ? detail.channel_result.filter(item => item && typeof item === 'object') as Record<string, unknown>[]
    : [];
  const uploading = Object.values(uploads).some(Boolean);
  const uploadChanged = (key: string, value: boolean) =>
    setUploads(previous => ({ ...previous, [key]: value }));
  const payload = () => ({
    id: detail.id,
    request_id: requestId.current,
    file_list: files,
    channel_result: channels.map(channel => ({
      ...channel,
      file_list: channelFiles[licenseChannelKey(channel)] ?? [],
    })),
    activation_code: activationCode,
    explain: explanation,
    confirm_opened: confirmed,
  });
  return <section className="space-y-4">
    <p className="text-sm">
      {platform ? '在目标平台完成本次申请的功能开通后确认。' : '上传授权工具生成的真实文件，登记后可在申请详情查看和下载。'}
    </p>
    {platform ? <Checkbox checked={confirmed} disabled={saving} onChange={event => setConfirmed(event.target.checked)}>
      已完成本次申请的平台功能开通
    </Checkbox> : byChannel ? channels.map(channel => {
      const key = licenseChannelKey(channel);
      return <section key={key} className="space-y-2 rounded border p-3">
        <p>{String(channel.channel_name ?? '申请通道')} · {String(channel.channel_mac ?? '')}</p>
        <LicenseFileUpload value={channelFiles[key] ?? []} disabled={saving} onUploadingChange={value => uploadChanged(key, value)}
          onChange={value => setChannelFiles(previous => ({ ...previous, [key]: value }))} />
      </section>;
    }) : <LicenseFileUpload value={files} onChange={setFiles} disabled={saving} onUploadingChange={value => uploadChanged('file', value)} />}
    {!platform && <label className="block space-y-1">
      <span>授权工具生成的激活码（如有）</span>
      <Input value={activationCode} disabled={saving} onChange={event => setActivationCode(event.target.value)} />
    </label>}
    <label className="block space-y-1">
      <span>办理说明</span>
      <Input.TextArea value={explanation} maxLength={2000} disabled={saving} onChange={event => setExplanation(event.target.value)} />
    </label>
    {error && <Alert type="error" message={error} />}
    <Button type="primary" loading={saving} disabled={uploading || saving} onClick={async () => {
      const body = payload();
      const validation = licenseAuthorizationError(body, detail, applyType, softwareType);
      if (validation) { setError(validation); return; }
      setSaving(true);
      setError('');
      try {
        await http.post('/api/delivery-migrated/software-licenses/authorization-result', body);
        onSaved();
      } catch (failure) {
        setError(getErrorMessage(failure, '授权结果保存失败，请稍后重试'));
      } finally { setSaving(false); }
    }}>{platform ? '确认已开通' : '登记授权结果'}</Button>
  </section>;
}
