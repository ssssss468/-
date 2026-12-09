import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Table, Modal, Input, Select, Alert, Button } from 'antd';
import type { TableColumnsType } from 'antd';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  BusinessRecord,
  ListQuery,
  ProjectResourceResult,
} from '@shared/api.interface';
import { display } from '@/pages/service-center/RecordEditor';
import { getApiErrorMessage } from '@/lib/api-error';

export default function SubsystemsPage() {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string | undefined>();
  const [cursor, setCursor] = useState<string | undefined>();
  const [previous, setPrevious] = useState<(string | undefined)[]>([]);
  const [selected, setSelected] = useState<BusinessRecord | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(input.trim());
      setCursor(undefined);
      setPrevious([]);
    }, 350);
    return () => clearTimeout(timer);
  }, [input]);
  const data = useQuery({
    queryKey: ['base-subsystem-catalog', search, status, cursor],
    queryFn: async (): Promise<ProjectResourceResult> => {
      const params: ListQuery = { search, status, cursor, pageSize: 20 };
      const response = await axiosForBackend({
        url: '/api/delivery-migrated/subsystem-management',
        method: 'GET',
        params,
      });
      return response.data;
    },
  });
  const projects = (row: BusinessRecord) => {
    const ids = row.values['所属项目'];
    return Array.isArray(ids) && ids.length
      ? ids.map((id: string, index: number) => (
          <Link key={id} to={'/projects/' + id}>
            {row.labels['所属项目']?.[index] || '项目名称待补充'}
          </Link>
        ))
      : '—';
  };
  const parkcode = (row: BusinessRecord) => (
    <div>
      {display(row, '业务系统parkcode')}
      {!row.values['业务系统parkcode'] && row.values['来源parkcode'] && (
        <small style={{ display: 'block', color: '#737a80' }}>
          来源：{display(row, '来源parkcode')}（待核实）
        </small>
      )}
    </div>
  );
  const columns: TableColumnsType<BusinessRecord> = [
    {
      title: '业务系统名称／所属项目',
      key: 'name',
      width: 310,
      render: (_value, row) => (
        <div>
          <strong>{row.name || '系统名称未登记'}</strong>
          <div>{projects(row)}</div>
        </div>
      ),
    },
    {
      title: '软件类型',
      key: 'software',
      width: 150,
      render: (_value, row) => display(row, '软件类型'),
    },
    {
      title: 'ParkCode',
      key: 'parkcode',
      width: 210,
      render: (_value, row) => parkcode(row),
    },
    {
      title: '解决方案',
      key: 'solution',
      width: 140,
      render: (_value, row) => display(row, '解决方案标签'),
    },
    {
      title: '关联合同',
      key: 'contract',
      width: 110,
      render: (_value, row) => display(row, '关联合同'),
    },
    {
      title: '授权有效期',
      key: 'authorization',
      width: 140,
      render: (_value, row) => display(row, '授权有效期'),
    },
    {
      title: '核实状态',
      key: 'status',
      width: 110,
      render: (_value, row) => display(row, '实例核实状态'),
    },
    {
      title: '',
      key: 'view',
      width: 80,
      render: (_value, row) => (
        <Button type="link" onClick={() => setSelected(row)}>
          查看
        </Button>
      ),
    },
  ];
  return (
    <div className="business-page">
      <div className="page-heading">
        <div>
          <h1>子系统管理</h1>
        </div>
        <div className="heading-actions">
          {data.data?.total !== undefined && (
            <span>共 {data.data.total.toLocaleString()} 条</span>
          )}
          <span className="edition-tag">只读浏览</span>
        </div>
      </div>
      <section className="directory-panel" style={{ padding: 20 }}>
        <div
          className="directory-toolbar"
          style={{ display: 'flex', gap: 12, marginBottom: 20 }}
        >
          <Input
            aria-label="搜索子系统"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="搜索系统名称、软件类型或ParkCode"
            style={{ width: 360 }}
            allowClear
          />
          <Select
            aria-label="子系统核实状态"
            value={status}
            onChange={(value: string | undefined) => {
              setStatus(value);
              setCursor(undefined);
              setPrevious([]);
            }}
            allowClear
            placeholder="全部核实状态"
            style={{ width: 160 }}
            options={['待核实', '已核实'].map((value: string) => ({
              label: value,
              value,
            }))}
          />
          <Button onClick={() => data.refetch()} loading={data.isFetching}>
            刷新
          </Button>
        </div>
        {data.error ? (
          <Alert
            type="error"
            message={getApiErrorMessage(data.error)}
            action={<Button onClick={() => data.refetch()}>重试</Button>}
          />
        ) : (
          <Table<BusinessRecord>
            rowKey="id"
            loading={data.isFetching}
            columns={columns}
            dataSource={data.data?.items ?? []}
            scroll={{ x: 1250 }}
            pagination={false}
          />
        )}
        <div className="directory-pagination">
          <span>第 {previous.length + 1} 页</span>
          <div>
            <Button
              disabled={!previous.length || data.isFetching}
              onClick={() => {
                setCursor(previous[previous.length - 1]);
                setPrevious(previous.slice(0, -1));
              }}
            >
              上一页
            </Button>
            <Button
              disabled={!data.data?.hasMore || data.isFetching}
              onClick={() => {
                setPrevious([...previous, cursor]);
                setCursor(data.data?.nextCursor);
              }}
            >
              下一页
            </Button>
          </div>
        </div>
      </section>
      <Modal
        title={selected?.name || '子系统档案'}
        open={Boolean(selected)}
        footer={null}
        onCancel={() => setSelected(null)}
        width={760}
      >
        {selected && (
          <dl className="master-profile">
            <dt>所属项目</dt>
            <dd>{projects(selected)}</dd>
            {[
              '软件类型',
              '解决方案标签',
              '业务系统parkcode',
              '来源parkcode',
              '关联合同',
              '授权有效期',
              '实例核实状态',
            ].map((field: string) => (
              <div key={field}>
                <dt>
                  {field === '来源parkcode' ? '来源ParkCode（待核实）' : field}
                </dt>
                <dd>{display(selected, field)}</dd>
              </div>
            ))}
          </dl>
        )}
      </Modal>
    </div>
  );
}
