import { useState } from 'react';
import { Alert, Button, Checkbox, Input, InputNumber, Select } from 'antd';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { validApplicationLink } from '@shared/delivery-source/license-validation';

const api = '/api/delivery-migrated/software-licenses/';
interface Channel { id: string; name: string; code: string }
interface Selection<T> { value?: T; onChange?: (next: T) => void }
interface SelectedChannel extends Channel { channel_mac: string }
export function ApplicationChannels({ value = [], onChange, options }: Selection<SelectedChannel[]> & { options: Channel[] }) {
  return <div className="space-y-2">
    {options.map(channel => {
      const selected = value.find(row => row.id === channel.id);
      return <div key={channel.id} className="flex flex-wrap items-center gap-3 rounded border p-2">
        <Checkbox checked={Boolean(selected)} onChange={event => onChange?.(event.target.checked
          ? [...value, { ...channel, channel_mac: '' }] : value.filter(row => row.id !== channel.id))}>
          {channel.name || channel.code} {channel.code}
        </Checkbox>
        {selected && <Input value={selected.channel_mac} placeholder="填写通道MAC地址" className="max-w-xs"
          onChange={event => onChange?.(value.map(row => row.id === channel.id
            ? { ...row, channel_mac: event.target.value } : row))} />}
      </div>;
    })}
    {value.some(row => !options.some(c => c.id === row.id)) && <Button onClick={() => onChange?.([])}>清除失效通道</Button>}
  </div>;
}

export interface OpenMaterials { applyCode: string; applyOnlineUrl: string }
export function ApplicationLink({ value, onChange }: Selection<OpenMaterials>) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await http.post<OpenMaterials>(api + 'open-application', {});
      if (!data.applyCode || !validApplicationLink(data.applyOnlineUrl)) throw new Error('申请资料链接无效，请重试');
      onChange?.(data);
    } catch (e) { setError(getErrorMessage(e, '获取申请资料失败，请重试')); }
    finally { setLoading(false); }
  }
  return <div className="space-y-2">
    {value?.applyCode && validApplicationLink(value.applyOnlineUrl)
      ? <><div>申请码 {value.applyCode}</div><a href={value.applyOnlineUrl} target="_blank" rel="noopener noreferrer">打开申请表填写资料</a></>
      : <Button loading={loading} onClick={load}>点击填写开放平台申请资料</Button>}
    {error && <Alert type="warning" message={error} />}
  </div>;
}

interface Order {
  entry_id: string; material_id: string; material_name: string; remaining: number;
  erp_number: string; selectedChannels: string[]; useQuantity: number;
}
export function ErpOrders({ value = [], onChange, request, channels, disabled }: Selection<Order[]> & {
  request: Record<string, unknown>; channels: Channel[]; disabled: boolean;
}) {
  const [options, setOptions] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await http.post<Order[]>(api + 'erp-orders', request);
      if (!data.length) { setError('未找到可用订单，可不关联明细继续申请'); return; }
      setOptions(data);
      onChange?.(data.filter((item, i) => data.findIndex(row => row.material_id === item.material_id) === i));
    } catch (e) { setError(getErrorMessage(e, 'ERP明细获取失败，可重试或不关联明细继续申请')); }
    finally { setLoading(false); }
  }
  return <div className="space-y-2">
    <Button loading={loading} disabled={disabled} onClick={load}>获取ERP订单明细</Button>
    {disabled && <div>查询需要合同编号和车场编码</div>}
    {error && <Alert type="warning" message={error} />}
    {value.map((row, i) => {
      const intercom = String(row.material_name ?? '').includes('移动云对讲');
      const change = (patch: Partial<Order>) => onChange?.(value.map((item, j) => j === i ? { ...row, ...patch } : item));
      return <div key={row.entry_id} className="space-y-2 rounded border p-3">
        <div>{row.material_name} · 剩余 {row.remaining}</div>
        <div>当前订单</div>
        <Select className="w-full" value={row.entry_id} onChange={id => {
            const selected = options.find(option => option.entry_id === id);
            if (selected) change(selected);
          }}
          options={(options.length ? options : [row]).filter(item => item.material_id === row.material_id)
            .map(item => ({ label: `${item.erp_number} · 剩余 ${item.remaining}`, value: item.entry_id }))} />
        {intercom && <Select className="w-full" placeholder="选择移动云对讲通道" mode="multiple" value={row.selectedChannels}
          options={channels.map(channel => ({ label: `${channel.name} · ${channel.code}`, value: channel.id }))}
          onChange={ids => change({ selectedChannels: ids, useQuantity: ids.length })} />}
        <div>本次使用 <InputNumber min={1} precision={0} disabled={intercom} value={row.useQuantity}
          onChange={qty => change({ useQuantity: qty ?? 1 })} /></div>
      </div>;
    })}
    {!!value.length && <Button onClick={() => onChange?.([])}>移除订单明细</Button>}
  </div>;
}
