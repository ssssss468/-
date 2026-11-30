import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import type {
  BusinessRecord,
  EntityKey,
  FieldDefinition,
  ListQuery,
} from '../../../../shared/api.interface';
import { useService } from './service-context';
import { display } from './RecordEditor';
import ProjectRelationGroups from './ProjectRelationGroups';
interface RelationsProps {
  entity: 'parties' | 'contacts';
  id: string;
  contacts?: boolean;
}
function RelationSkeleton() {
  return (
    <div aria-label="正在加载关联资料">
      {Array.from({ length: 5 }, (_: unknown, index: number) => (
        <div className="relation-card" key={index}>
          <div className="relation-information">
            <Skeleton className="h-5 w-48 mb-3" />
            <Skeleton className="h-4 w-64 mb-3" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
      ))}
    </div>
  );
}
function RelatedProjects({ entity, id, contacts = false }: RelationsProps) {
  const { metadata, version } = useService();
  const [cursor, setCursor] = useState<string | undefined>();
  const [previous, setPrevious] = useState<(string | undefined)[]>([]);
  const key: EntityKey =
    entity === 'parties' && !contacts ? 'partyRelations' : 'contactRelations';
  const query: ListQuery = {
    ...(entity === 'parties' ? { partyId: id } : { contactId: id }),
    all: true,
    pageSize: 20,
    cursor,
  };
  const data = useQuery({
    queryKey: ['directory-relations', entity, id, contacts, cursor, version],
    queryFn: () => serviceCenter.list(key, query),
    enabled: metadata.connected,
  });
  if (data.isPending) return <RelationSkeleton />;
  if (data.error)
    return (
      <div className="inline-error">
        {getApiErrorMessage(data.error)}
        <Button variant="ghost" onClick={() => data.refetch()}>
          重试
        </Button>
      </div>
    );
  return (
    <>
      <ProjectRelationGroups
        rows={data.data.items}
        renderCard={(row: BusinessRecord) => {
          const projectIds: string[] = Array.isArray(row.values['所属项目'])
            ? row.values['所属项目']
            : [];
          const contactIds: string[] = Array.isArray(row.values['联系人'])
            ? row.values['联系人']
            : [];
          const partyIds: string[] = Array.isArray(
            row.values['对接运营／使用方'],
          )
            ? row.values['对接运营／使用方']
            : [];
          return (
            <article key={row.id} className="relation-card">
              <div className="relation-information">
                <div className="relation-title">
                  <h3>
                    {projectIds.map((projectId: string, index: number) => (
                      <Link key={projectId} to={'/projects/' + projectId}>
                        {row.labels['所属项目']?.[index] || '查看项目'}
                      </Link>
                    ))}
                  </h3>
                  <span
                    className={
                      'status-pill ' +
                      (row.effectiveStatus === '当前有效'
                        ? 'active'
                        : 'pending')
                    }
                  >
                    {row.effectiveStatus || '待核实'}
                  </span>
                </div>
                {contacts && (
                  <p>
                    联系人：
                    {contactIds.map((contactId: string, index: number) => (
                      <Link
                        key={contactId}
                        to={'/directory/contacts/' + contactId}
                      >
                        {row.labels['联系人']?.[index] || '查看联系人'}
                      </Link>
                    ))}{' '}
                    · {display(row, '联系电话')}
                  </p>
                )}
                {key === 'contactRelations' ? (
                  <>
                    <p>
                      项目职责：
                      {display(row, '项目职责') === '—'
                        ? '待补充'
                        : display(row, '项目职责')}
                    </p>
                    {row.values['原系统职位'] && (
                      <p>原系统职位：{display(row, '原系统职位')}</p>
                    )}
                    {!contacts && (
                      <p>
                        对接运营／使用方：
                        {partyIds.length
                          ? partyIds.map((partyId: string, index: number) => (
                              <Link
                                key={partyId}
                                to={'/directory/parties/' + partyId}
                              >
                                {row.labels['对接运营／使用方']?.[index] ||
                                  '查看运营／使用方'}
                              </Link>
                            ))
                          : '未登记'}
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
                  有效期：{display(row, '生效日期')} 至{' '}
                  {display(row, '结束日期')}
                </small>
              </div>
            </article>
          );
        }}
      />
      <div className="directory-pagination">
        <span>
          第 {previous.length + 1} 页 · 本页 {data.data.items.length} 条
        </span>
        <div>
          <Button
            variant="outline"
            size="sm"
            disabled={!previous.length || data.isFetching}
            onClick={() => {
              setCursor(previous[previous.length - 1]);
              setPrevious(previous.slice(0, -1));
            }}
          >
            <ChevronLeft size={15} />
            上一页
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!data.data.hasMore || data.isFetching}
            onClick={() => {
              setPrevious([...previous, cursor]);
              setCursor(data.data.nextCursor);
            }}
          >
            下一页
            <ChevronRight size={15} />
          </Button>
        </div>
      </div>
    </>
  );
}
export default function DirectoryDetailPage() {
  const { entity = '', id = '' } = useParams();
  const valid: boolean = entity === 'parties' || entity === 'contacts';
  const key: 'parties' | 'contacts' =
    entity === 'contacts' ? 'contacts' : 'parties';
  const { metadata, version } = useService();
  const [tab, setTab] = useState('projects');
  useEffect(() => {
    setTab('projects');
    window.scrollTo({ top: 0 });
  }, [entity, id]);
  const data = useQuery({
    queryKey: ['directory-detail', key, id, version],
    queryFn: () => serviceCenter.get(key, id),
    enabled: valid && metadata.connected,
  });
  if (!valid) return <Navigate to="/projects" replace />;
  const def = metadata.entities.find((item) => item.key === key);
  const title: string = key === 'parties' ? '运营／使用方档案' : '联系人档案';
  return (
    <div className="business-page">
      <Link className="back-link" to={'/directory/' + key}>
        <ArrowLeft size={16} />
        返回{title}
      </Link>
      {data.isPending ? (
        <RelationSkeleton />
      ) : data.error ? (
        <div className="connection-panel">
          <p>{getApiErrorMessage(data.error)}</p>
          <Button variant="outline" onClick={() => data.refetch()}>
            重试
          </Button>
        </div>
      ) : (
        <>
          <div className="page-heading">
            <h1>{data.data.name}</h1>
            <span className="edition-tag">只读浏览</span>
          </div>
          <section
            className="directory-panel master-profile"
            aria-label={title}
          >
            <dl>
              {def.fields
                .filter(
                  (field: FieldDefinition) =>
                    !field.secondary &&
                    field.key !== def.nameField &&
                    field.key !== '备注',
                )
                .map((field: FieldDefinition) => (
                  <div key={field.key}>
                    <dt>{field.label}</dt>
                    <dd>{display(data.data, field.key)}</dd>
                  </div>
                ))}
            </dl>
          </section>
          <section
            className="directory-panel master-projects"
            aria-label="项目关联资料"
          >
            <div className="master-tabs">
              <Button
                variant={tab === 'projects' ? 'default' : 'ghost'}
                onClick={() => setTab('projects')}
              >
                关联项目
              </Button>
              {key === 'parties' && (
                <Button
                  variant={tab === 'contacts' ? 'default' : 'ghost'}
                  onClick={() => setTab('contacts')}
                >
                  项目联系人
                </Button>
              )}
            </div>
            <RelatedProjects
              key={key + id + tab}
              entity={key}
              id={id}
              contacts={key === 'parties' && tab === 'contacts'}
            />
          </section>
        </>
      )}
    </div>
  );
}
