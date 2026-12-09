import { useEffect, useState } from 'react';
import { Table, Modal, Form, Input, InputNumber, Select, Button, Alert, message } from 'antd';
import type { TableColumnsType } from 'antd';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { SOFTWARE_SYSTEMS, type SoftwareSystem } from '@shared/delivery-source/subsystem-rules';
interface Row {
    id: string;
    name: string;
    projectId: string;
    contractId: string;
    productType: string;
    systemSoftware: string;
    parkcode: string | null;
    authorizationTime: string | null;
    createdAt: string;
    parkingSpaceCount: number | null;
    channelCount: number | null;
}
interface Option {
    id: string;
    name: string;
}
export default function SubsystemsPage() {
    const [rows, setRows] = useState<Row[]>([]), [projects, setProjects] = useState<Option[]>([]), [contracts, setContracts] = useState<Option[]>([]), [error, setError] = useState(''), [keyword, setKeyword] = useState(''), [loading, setLoading] = useState(false), [mode, setMode] = useState(''), [selected, setSelected] = useState<Row | null>(null);
    const [directoryState, setDirectoryState] = useState('idle');
    const [form] = Form.useForm();
    const category = Form.useWatch('productType', form) as SoftwareSystem | undefined;
    const showSpaces = !!category && category !== '人行门禁系统';
    const showChannels = category === '停车收费系统';
    async function load() { setLoading(true); try {
        const [r, o] = await Promise.all([http.get<Row[]>('/api/delivery-migrated/subsystem-management'), http.get<{
                directory?: { state: string; message?: string };
                projects: Option[];
                contracts: Option[];
            }>('/api/delivery-migrated/subsystem-management/options')]);
        setDirectoryState(o.data.directory?.state ?? 'ready');
        setRows(r.data);
        setProjects(o.data.projects);
        setContracts(o.data.contracts);
        setError(o.data.directory?.state === 'error' ? o.data.directory.message || '项目与合同选项同步失败，请重试' : '');
    }
    catch {
        setError('子系统数据加载失败，请检查权限或重试');
    }
    finally {
        setLoading(false);
    } }
    useEffect(() => { void load(); }, []);
    useEffect(() => { if (directoryState !== 'syncing') return; const timer = setInterval(() => void load(), 5000); return () => clearInterval(timer); }, [directoryState]);
    function open(value: Row | null, next: string) { setSelected(value); form.resetFields(); if (value)
        form.setFieldsValue({ ...value, parkcode: value.parkcode ?? '', authorizationTime: value.authorizationTime ?? '' }); setMode(next); }
    async function save() { try {
        const value = await form.validateFields();
        if (selected)
            await http.put('/api/delivery-migrated/subsystem-management/' + selected.id, value);
        else
            await http.post('/api/delivery-migrated/subsystem-management', { ...value, parkcode: '' });
        message.success('已保存');
        setMode('');
        await load();
    }
    catch {
        message.error('未保存成功，请检查必填字段、权限或网络');
    } }
    const columns: TableColumnsType<Row> = [{ title: '子系统名称', dataIndex: 'name', width: 200, fixed: 'left', render: (_, r) => <Button type="link" onClick={() => open(r, '查看')}>{r.name}</Button> }, { title: '关联项目', dataIndex: 'projectId', width: 200, render: v => projects.find(p => p.id === v)?.name || '项目资料不可用' }, { title: '软件系统', dataIndex: 'productType', width: 150 }, { title: '所属平台', dataIndex: 'systemSoftware', width: 150 }, { title: '车场编码', dataIndex: 'parkcode', width: 160 }, { title: '车位数', dataIndex: 'parkingSpaceCount', width: 100 }, { title: '通道数', dataIndex: 'channelCount', width: 100 }, { title: '创建时间', dataIndex: 'createdAt', width: 190, render: v => new Date(v).toLocaleString() }, { title: '操作', width: 170, fixed: 'right', render: (_, r) => <><Button type="link" onClick={() => open(r, '编辑')}>编辑</Button><Button type="link" onClick={() => open(r, '关联项目')}>关联项目</Button></> }];
    return <div className="space-y-6 p-8"><div className="flex justify-between"><h1 className="text-2xl font-semibold">子系统管理</h1><Button type="primary" onClick={() => open(null, '创建')}>创建子系统</Button></div>{directoryState === 'syncing' && <Alert type="info" message="正在更新本系统项目与合同选项"/>}{error && <Alert type="error" message={error} action={<Button onClick={load}>重试</Button>}/>}<div className="flex gap-3"><Input value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="搜索子系统名称" style={{ width: 280 }}/><Button onClick={load}>刷新</Button></div><Table rowKey="id" loading={loading} columns={columns} dataSource={rows.filter(r => r.name.includes(keyword))} scroll={{ x: 1250 }} pagination={{ pageSize: 20, showSizeChanger: false }}/><Modal open={!!mode} title={mode + '子系统'} onCancel={() => setMode('')} onOk={save} okButtonProps={{ disabled: mode === '查看' }} width={760}><Form form={form} layout="vertical" disabled={mode === '查看'}><div className="grid grid-cols-2 gap-x-5">{['name', 'projectId', 'contractId', 'productType', 'systemSoftware', 'authorizationTime'].map((key, i) => <Form.Item key={key} name={key} label={['子系统名称', '关联项目', '销售合同', '软件系统', '所属平台', '授权时间'][i]} rules={i < 5 ? [{ required: true, message: '请填写此项' }] : []}>{key === 'projectId' || key === 'contractId' ? <Select disabled={mode === '关联项目' && key !== 'projectId'} options={(key === 'projectId' ? projects : contracts).map(o => ({ label: o.name, value: o.id }))} showSearch optionFilterProp="label"/> : key === 'productType' ? <Select disabled={mode === '关联项目'} options={Object.keys(SOFTWARE_SYSTEMS).map(v => ({ label: v, value: v }))} onChange={() => form.setFieldsValue({ systemSoftware: undefined, parkingSpaceCount: null, channelCount: null })}/> : key === 'systemSoftware' ? <Select disabled={!category || mode === '关联项目'} options={(category ? SOFTWARE_SYSTEMS[category] : []).map(v => ({ label: v, value: v }))}/> : <Input disabled={mode === '关联项目'}/>}</Form.Item>)}<Form.Item name="parkcode" label="车场编码"><Input disabled={!selected || mode === '关联项目'} placeholder={!selected ? '创建时为空，授权上线后回填' : '仅支持云车场同步，接口待接入'}/></Form.Item>{showSpaces && <Form.Item name="parkingSpaceCount" label="车位数" rules={[{ required: true, message: '请填写车位数' }]} preserve={false}><InputNumber min={0} precision={0} disabled={mode === '关联项目'}/></Form.Item>}{showChannels && <Form.Item name="channelCount" label="通道数" rules={[{ required: true, message: '请填写通道数' }]} preserve={false}><InputNumber min={0} precision={0} disabled={mode === '关联项目'}/></Form.Item>}</div><Alert type="info" message="软件授权接口及跨系统子系统ID映射尚未配置。当前保存子系统不会冒充已发起授权；授权补充字段和申请入口见软件授权模块。"/></Form></Modal></div>;
}
