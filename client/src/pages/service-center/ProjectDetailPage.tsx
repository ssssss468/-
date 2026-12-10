import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRightLeft,
  Building2,
  ContactRound,
  Edit3,
  LoaderCircle,
  MapPin,
  Phone,
  Plus,
  ShieldCheck,
  UserRound,
  UsersRound,
  XCircle,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import type {
  BusinessRecord,
  EntityKey,
} from '@shared/api.interface';
import { AFTER_SALES_OWNER_LABELS } from '@shared/api.interface';
import { useService } from './service-context';
import RecordEditor, { display } from './RecordEditor';
import HandoverDialog from './HandoverDialog';
import ProjectResourcesPanel from './ProjectResourcesPanel';
import ProjectPeoplePanel from './ProjectPeoplePanel';
import ProjectGridPanel from './ProjectGridPanel';
import DispatchOwner from './DispatchOwner';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
import { WorkArchiveList } from './WorkArchivePage';

export default function ProjectDetailPage({ projectId, returnTo }: { projectId?: string; returnTo?: string }) {
  const params = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const id = projectId ?? params.id ?? '';
  const { metadata, version, changed } = useService();
  const connected = Boolean(projectId || metadata?.connected);
  const projectDefinition = metadata?.entities.find((item) => item.key === 'projects');
  const writesEnabled = !returnTo && Boolean(metadata?.writesEnabled && projectDefinition && !projectDefinition.readOnly);
  const canAddContact = writesEnabled && Boolean(metadata?.access?.write.includes('contacts'));
  const canReadWorkArchive = !returnTo && Boolean(metadata?.access?.read.includes('workArchive'));
  const setTab = (next: string) => setSearchParams((current) => {
    const params = new URLSearchParams(current);
    if (next === 'overview') params.delete('tab');
    else params.set('tab', next);
    return params;
  }, { replace: true });
  const [editor, setEditor] = useState<{
    entity: EntityKey;
    record?: BusinessRecord;
    newProjectContact?: boolean;
  } | null>(null);
  const [handover, setHandover] = useState<BusinessRecord | null>(null);
  const [ending, setEnding] = useState<{
    key: EntityKey;
    record: BusinessRecord;
  } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const project = useQuery({
    queryKey: ['project', id, version],
    queryFn: () => serviceCenter.get('projects', id),
    enabled: connected,
  });
  const units = useQuery({
    queryKey: ['project-units', id, version],
    queryFn: () =>
      serviceCenter.list('partyRelations', { projectId: id, all: true }),
    enabled: Boolean(project.data),
  });
  const contacts = useQuery({
    queryKey: ['project-contacts', id, version],
    queryFn: () =>
      serviceCenter.list('contactRelations', { projectId: id, all: true }),
    enabled: Boolean(project.data),
  });
  const customerContacts: BusinessRecord[] = (
    contacts.data?.items ?? []
  ).filter(
    (r: BusinessRecord) =>
      !(
        Array.isArray(r.values['项目职责']) &&
        r.values['项目职责'].length === 1 &&
        r.values['项目职责'].includes('服务商对接人')
      ),
  );
  const teamContacts: BusinessRecord[] = (contacts.data?.items ?? []).filter(
    (r: BusinessRecord) =>
      Array.isArray(r.values['项目职责']) &&
      r.values['项目职责'].includes('服务商对接人') &&
      r.effectiveStatus === '当前有效',
  );
  const activeUnits = (units.data?.items ?? []).filter(
    (r: BusinessRecord) => r.effectiveStatus === '当前有效',
  );
  const activeContacts = customerContacts.filter(
    (r: BusinessRecord) => r.effectiveStatus === '当前有效',
  );
  const pendingUnits: BusinessRecord[] = (units.data?.items ?? []).filter(
    (r: BusinessRecord) =>
      r.effectiveStatus === '待核实' || r.effectiveStatus === '日期异常',
  );
  const pendingContacts: BusinessRecord[] = (contacts.data?.items ?? []).filter(
    (r: BusinessRecord) =>
      r.effectiveStatus === '待核实' || r.effectiveStatus === '日期异常',
  );
  const reload = (): void => {
    project.refetch();
    units.refetch();
    contacts.refetch();
  };
  const endRelation = async (): Promise<void> => {
    if (!ending) return;
    setBusy(true);
    setError('');
    const date: string = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    try {
      await serviceCenter.save(
        ending.key,
        {
          requestId: crypto.randomUUID(),
          values: { 关系确认状态: '停用', 结束日期: date },
        },
        ending.record.id,
      );
      changed();
      reload();
      setEnding(null);
    } catch (e: unknown) {
      setError(getApiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const tabs = [
    { key: 'overview', name: '项目概览' },
    { key: 'subsystems', name: '子系统' },
    { key: 'contracts', name: '关联合同' },
    { key: 'responsibilities', name: '服务责任' },
    { key: 'parties', name: '运营／使用方与联系人' },
    { key: 'team', name: '服务团队' },
    ...(canReadWorkArchive ? [{ key: 'work-orders', name: '售后工单' }] : []),
  ];
  const tab = tabs.find((item) => item.key === searchParams.get('tab'))?.key ?? 'overview';
  const relationCard = (row: BusinessRecord, key: EntityKey) => {
    const isContact: boolean = key === 'contactRelations';
    const name: string = display(row, isContact ? '联系人' : '运营／使用方');
    const phone: string = isContact ? display(row, '联系电话') : '';
    const linkedValue = row.values[isContact ? '联系人' : '运营／使用方'];
    const archiveId: string = Array.isArray(linkedValue) ? linkedValue[0] : '';
    return (
      <article
        key={row.id}
        className={
          'relation-card' +
          (row.effectiveStatus === '待核实' ||
          row.effectiveStatus === '日期异常'
            ? ' pending-relation'
            : row.effectiveStatus !== '当前有效'
              ? ' archived-relation'
              : '')
        }
      >
        <div className="relation-card-main">
          <div className="relation-symbol">
            {isContact ? <UserRound size={22} /> : <Building2 size={22} />}
          </div>
          <div className="relation-information">
            <div className="relation-title">
              <h3>{archiveId && !returnTo ? <Link to={'/directory/' + (isContact ? 'contacts' : 'parties') + '/' + archiveId}>{name}</Link> : name}</h3>
              {row.values['主要联系人'] === true && (
                <span className="primary-tag">主要联系人</span>
              )}
              <span
                className={
                  'status-pill ' +
                  (row.effectiveStatus === '当前有效' ? 'active' : 'pending')
                }
              >
                {row.effectiveStatus || '待核实'}
              </span>
            </div>
            {isContact ? (
              <>
                <p className="contact-phone">
                  <Phone size={14} />
                  {phone !== '—' && /^[+\d\s-]{6,}$/.test(phone) ? (
                    <UniversalLink to={'tel:' + phone.replace(/\s/g, '')}>{phone}</UniversalLink>
                  ) : phone === '—' ? (
                    '电话待补充'
                  ) : (
                    phone
                  )}
                </p>
                <p>
                  {display(row, '对接运营／使用方') === '—'
                    ? '运营／使用方未登记'
                    : display(row, '对接运营／使用方')}
                  <span className="dot-separator">·</span>
                  {display(row, '项目职责') === '—'
                    ? '项目职责待补充'
                    : display(row, '项目职责')}
                </p>
                {row.values['原系统职位'] && (
                  <p className="source-position">
                    原系统职位：{display(row, '原系统职位')}
                  </p>
                )}
              </>
            ) : (
              <p>
                负责范围：
                {display(row, '负责范围') === '—'
                  ? '待补充'
                  : display(row, '负责范围')}
              </p>
            )}
            <small>
              {display(row, '生效日期') === '—' &&
              display(row, '结束日期') === '—'
                ? '有效期未记录'
                : '有效期：' +
                  display(row, '生效日期') +
                  ' 至 ' +
                  display(row, '结束日期')}
            </small>
          </div>
        </div>
        {writesEnabled && (
          <div className="relation-actions">
            <Button
              size="sm"
              variant="ghost"
              disabled={!writesEnabled}
              onClick={() => setEditor({ entity: key, record: row })}
            >
              <Edit3 size={14} />
              调整
            </Button>
            {row.effectiveStatus === '当前有效' && (
              <>
                {!isContact && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!writesEnabled}
                    onClick={() => setHandover(row)}
                  >
                    <ArrowRightLeft size={14} />
                    办理交接
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!writesEnabled}
                  onClick={() => {
                    setError('');
                    setEnding({ key, record: row });
                  }}
                >
                  结束关系
                </Button>
              </>
            )}
          </div>
        )}
      </article>
    );
  };
  if (project.isPending && connected)
    return (
      <div className="page-loading">
        <LoaderCircle className="spin" />
        正在载入项目档案
      </div>
    );
  if (project.error || !project.data)
    return (
      <div className="business-page">
        <Link to={returnTo ?? '/projects'} className="back-link">
          <ArrowLeft size={16} />
          {returnTo ? '返回工单' : '返回项目清单'}
        </Link>
        <div className="empty-state">
          <Building2 size={32} />
          <h3>项目资料暂时无法载入</h3>
          <p>
            {project.error
              ? getApiErrorMessage(project.error)
              : '请先完成数据连接。'}
          </p>
          <Button variant="outline" onClick={() => project.refetch()}>
            重试
          </Button>
        </div>
      </div>
    );
  const row: BusinessRecord = project.data;
  return (
    <div className="business-page project-detail">
      <Link to={returnTo ?? '/projects'} className="back-link">
        <ArrowLeft size={16} />
        {returnTo ? '返回工单' : '返回项目清单'}
      </Link>
      <div className="project-heading">
        <div className="project-building">
          <Building2 size={30} />
        </div>
        <div>
          <div className="eyebrow">{display(row, '项目编号')}</div>
          <h1>{row.name}</h1>
          <p>
            <MapPin size={14} />
            {display(row, '详细地址')}
          </p>
        </div>
        <div className="project-heading-actions">
          <span
            className={
              'status-pill ' +
              (display(row, '项目状态').includes('核实') ? 'pending' : 'active')
            }
          >
            {display(row, '项目状态')}
          </span>
          {!returnTo && <Button
            variant="outline"
            disabled={!writesEnabled}
            onClick={() => setEditor({ entity: 'projects', record: row })}
          >
            <Edit3 size={15} />
            编辑项目
          </Button>}
        </div>
      </div>
      <div className="project-at-a-glance">
        <div>
          <span><Building2 size={15} />售后责任归属</span>
          <strong>{AFTER_SALES_OWNER_LABELS[display(row, '接单责任归属')] ?? '待核实'}</strong>
          {display(row, '接单责任归属') === '服务商负责' && (
            <strong>{display(row, '售后负责经销商') === '—' ? '经销商待配置' : display(row, '售后负责经销商')}</strong>
          )}
        </div>
        <div>
          <span>
            <UserRound size={15} />
            实际接单负责人
          </span>
          <DispatchOwner record={row} />
        </div>
        <div>
          <span>
            <ShieldCheck size={15} />
            所属服务网格
          </span>
          <Button
            variant="ghost"
            className="relation-summary-link"
            onClick={() => setTab('team')}
          >
            {display(row, '所属服务网格')}
          </Button>
        </div>
        <div>
          <span>
            <Building2 size={15} />
            当前运营／使用方
          </span>
          <strong>
            {units.error
              ? '暂时无法加载'
              : units.isPending
                ? '正在查询'
                : activeUnits
                    .map((unit: BusinessRecord) =>
                      display(unit, '运营／使用方'),
                    )
                    .join('、') || '暂无当前有效运营／使用方'}
          </strong>
          {pendingUnits.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="relation-summary-link"
              onClick={() => setTab('parties')}
            >
              {pendingUnits.length} 条待核实关联
            </Button>
          )}
        </div>
      </div>
      <section className="project-detail-surface">
        <nav className="project-tabs" aria-label="项目档案页签">
          {tabs.map((item) => (
            <Button
              variant="ghost"
              key={item.key}
              className={tab === item.key ? 'selected' : ''}
              aria-current={tab === item.key ? 'page' : undefined}
              onClick={() => {
                setTab(item.key);
              }}
            >
              {item.name}
            </Button>
          ))}
        </nav>
        {tab === 'work-orders' && canReadWorkArchive && (
          <div className="after-sales project-work-orders">
            <WorkArchiveList key={id} project={id} embedded />
          </div>
        )}
        {(tab === 'subsystems' ||
          tab === 'contracts' ||
          tab === 'responsibilities') && (
          <ProjectResourcesPanel key={id + tab} projectId={id} kind={tab} />
        )}
        {tab === 'overview' && (
          <div className="project-overview">
            <div className="overview-primary">
              <div className="section-heading">
                <h2>基本信息</h2>
              </div>
              <dl className="details-grid">
                {[
                  '项目名称',
                  '项目编号',
                  '项目状态',
                  '省',
                  '市',
                  '区／县',
                  '详细地址',
                ].map((field: string) => (
                  <div key={field}>
                    <dt>{field}</dt>
                    <dd>{display(row, field)}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <aside className="overview-contact">
              <div className="section-heading">
                <h2>日常联系</h2>
                <ContactRound size={18} />
              </div>
              {activeContacts.slice(0, 3).map((contact: BusinessRecord) => (
                <div className="quick-contact" key={contact.id}>
                  <strong>{display(contact, '联系人')}</strong>
                  <span>{display(contact, '项目职责')}</span>
                  <span>
                    <Phone size={13} />
                    {display(contact, '联系电话')}
                  </span>
                </div>
              ))}
              {contacts.error ? (
                <p className="inline-error">
                  {getApiErrorMessage(contacts.error)}
                </p>
              ) : contacts.isPending ? (
                <p>正在查询联系人</p>
              ) : (
                !activeContacts.length && (
                  <div className="compact-empty">
                    <ContactRound size={25} />
                    <p>当前联系人待补充</p>
                  </div>
                )
              )}
              {pendingContacts.length > 0 && (
                <p className="pending-contact-summary">
                  {pendingContacts.length} 位项目联系人待核实
                </p>
              )}
              <div className="heading-actions">
                <Button variant="outline" onClick={() => setTab('parties')}>
                  查看项目联系人
                </Button>
                {canAddContact && <Button onClick={() => setEditor({ entity: 'contactRelations', newProjectContact: true })}>
                  <Plus size={15} />新增项目联系人
                </Button>}
              </div>
            </aside>
          </div>
        )}
        {tab === 'parties' && (
          <div className="relation-section">
            <div className="section-heading">
              <div>
                <h2>运营／使用方与项目联系人</h2>
              </div>
              <div className="heading-actions">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="刷新项目关系"
                  disabled={units.isFetching || contacts.isFetching}
                  onClick={() => {
                    units.refetch();
                    contacts.refetch();
                  }}
                >
                  <RefreshCw size={16} />
                  刷新
                </Button>
                {writesEnabled && (
                  <Button
                    size="sm"
                    disabled={!writesEnabled}
                    onClick={() => setEditor({ entity: 'partyRelations' })}
                  >
                    <Plus size={15} />
                    关联运营／使用方
                  </Button>
                )}
                {writesEnabled && <Button size="sm" variant="outline"
                  onClick={() => setEditor({ entity: 'contactRelations' })}>关联已有联系人</Button>}
                {canAddContact && <Button size="sm"
                  onClick={() => setEditor({ entity: 'contactRelations', newProjectContact: true })}>
                  <Plus size={15} />新增项目联系人
                </Button>}
              </div>
            </div>
            {(units.isFetching || contacts.isFetching) && (
              <div className="small-loading">
                <LoaderCircle className="spin" size={16} />
                正在查询关系
              </div>
            )}
            {(units.error || contacts.error) && (
              <p className="inline-error">
                {getApiErrorMessage(units.error || contacts.error)}
              </p>
            )}
            {!units.error && !contacts.error && units.data && contacts.data && (
              <ProjectPeoplePanel
                operators={units.data.items}
                contacts={contacts.data.items}
                renderOperator={(relation: BusinessRecord) =>
                  relationCard(relation, 'partyRelations')
                }
                renderContact={(relation: BusinessRecord) =>
                  relationCard(relation, 'contactRelations')
                }
              />
            )}
          </div>
        )}
        {tab === 'team' && (
          <div className="relation-section">
            <div className="section-heading">
              <h2>服务执行安排</h2>
              <Button
                variant="outline"
                size="sm"
                disabled={!writesEnabled}
                onClick={() => setEditor({ entity: 'projects', record: row })}
              >
                调整配置
              </Button>
            </div>
            <div className="team-arrangement">
              <div>
                <ShieldCheck size={23} />
                <h3>售后接单安排</h3>
                <dl>
                  <dt>实际接单负责人</dt>
                  <dd>
                    <DispatchOwner record={row} />
                  </dd>
                  <dt>默认接单负责人</dt>
                  <dd>{display(row, '默认接单负责人')}</dd>
                  <dt>售后责任归属</dt>
                  <dd>
                    {AFTER_SALES_OWNER_LABELS[display(row, '接单责任归属')] ?? '待核实'}
                  </dd>
                  <dt>项目指定接单负责人</dt>
                  <dd>{display(row, '项目指定接单负责人')}</dd>
                  <dt>服务网格</dt>
                  <dd>{display(row, '所属服务网格')}</dd>
                </dl>
              </div>
              <div>
                <UsersRound size={23} />
                <h3>{display(row, '接单责任归属') === '服务商负责' ? '经销商售后服务' : '服务商协作'}</h3>
                <dl>
                  <dt>售后负责经销商</dt>
                  <dd>{display(row, '接单责任归属') === '服务商负责'
                    ? display(row, '售后负责经销商') : '总部负责时不适用'}</dd>
                  <dt>关联服务商</dt>
                  <dd>{display(row, '关联服务商')}</dd>
                </dl>
                {teamContacts.map((r: BusinessRecord) => (
                  <p key={r.id}>
                    {display(r, '联系人')} · {display(r, '联系电话')}
                  </p>
                ))}
              </div>
            </div>
            <h3>{display(row, '接单责任归属') === '服务商负责' ? '属地网格（参考）' : '总部服务网格'}</h3>
            <ProjectGridPanel
              gridIds={
                Array.isArray(row.values['所属服务网格'])
                  ? row.values['所属服务网格']
                  : []
              }
            />
          </div>
        )}
      </section>
      {editor && (
        <RecordEditor
          entity={editor.entity}
          record={editor.record}
          newProjectContact={editor.newProjectContact}
          fixed={
            editor.entity === 'partyRelations' ||
            editor.entity === 'contactRelations'
              ? { 所属项目: [id] }
              : {}
          }
          onClose={() => setEditor(null)}
          onSaved={() => {
            if (editor.newProjectContact) setTab('parties');
            reload();
          }}
        />
      )}
      {handover && (
        <HandoverDialog
          projectId={id}
          old={handover}
          contacts={contacts.data?.items ?? []}
          onClose={() => setHandover(null)}
          onSaved={reload}
        />
      )}
      {ending && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) setEnding(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>结束项目关系</DialogTitle>
              <DialogDescription>
                此关系将立即从当前有效名单中移出，单位、联系人档案和关系记录继续保留。
              </DialogDescription>
            </DialogHeader>
            <p>{ending.record.name}</p>
            {error && <p className="inline-error">{error}</p>}
            <DialogFooter>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setEnding(null)}
              >
                取消
              </Button>
              <Button disabled={busy} onClick={endRelation}>
                {busy ? (
                  <LoaderCircle className="spin" size={15} />
                ) : (
                  <XCircle size={15} />
                )}
                确认结束
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
