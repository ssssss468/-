import type { ReactNode } from 'react';
import { briefingFile } from '../../../../BriefingFile';
import { DELIVERY_NODE_LABELS, getTicketStatusLabel, type DeliveryNode } from '@shared/delivery-source/api.interface';
import type { MobileWorkInfo } from '@shared/delivery-source/mobile-work-info';
import { isDeliveryFieldVisible } from '@shared/delivery-source/requirement-visibility';
import { TicketAttachment } from '../../ticket-detail/TicketAttachment';
import { formatDateTime } from '../../tickets/format';
import SubsystemParkCodeList from '../../../../SubsystemParkCodeList';
import { UserDisplay } from '../../../components/business-ui/user-display';

interface WorkDetails {
  ticketNo: string;
  createdAt?: string;
  projectName: string | null;
  serviceAddress: string | null;
  info?: MobileWorkInfo;
  context: { title: string; status: string; currentNode: DeliveryNode | null };
}

export default function WorkInfoDetails({ work, compact = false }: { work: WorkDetails; compact?: boolean }) {
  const { info, context } = work;
  const rows: [string, ReactNode][] = [
    ['工单号', work.ticketNo],
    ['创建时间', work.createdAt ? formatDateTime(work.createdAt) : null],
    ['工单标题', context.title],
    ['工单状态', getTicketStatusLabel(context.status, 'delivery', context.currentNode)],
    ['当前节点', context.currentNode ? DELIVERY_NODE_LABELS[context.currentNode] : null],
    ['项目名称', work.projectName],
    ['销售合同', info?.contractNo],
    ['合同名称', info?.contractName],
    ['销售员', info?.salesName || (info?.salesUserId
      ? info.salesName === undefined ? <UserDisplay value={[info.salesUserId]} size="small"/> : '人员姓名暂不可用'
      : null)],
    ['服务地址', work.serviceAddress],
    ['项目负责人', info?.projectManagerName],
    ['运营方/管理方', info?.operatorInfo],
    ['现场联系人', info?.parkingContact],
    ['现场联系人联系方式', info?.parkingContactPhone],
    ['服务等级', info?.serviceLevel],
    ['施工要求', info?.constructionRequirement],
    ['调试要求', info?.debugRequirement],
    ['验收要求', info?.acceptanceRequirement],
    ['预期施工开始时间', info?.plannedConstructionStart ? formatDateTime(info.plannedConstructionStart) : null],
    ['预期施工结束时间', info?.plannedConstructionEnd ? formatDateTime(info.plannedConstructionEnd) : null],
    ['施工服务商', info?.constructionStaffName],
    ['调试服务商', info?.debugStaffName],
    ['协助调试服务商', info?.assistDebugStaffName],
    ['施工清单', info?.constructionChecklistUrl
      ? <TicketAttachment url={info.constructionChecklistUrl} name="点击查看文档" /> : null],
    ['施工交底资料', briefingFile(
      info?.constructionProjectList || (/^https?:\/\//i.test(info?.constructionProjectListUrl || '') ? '点击查看文档' : null),
      info?.constructionProjectListUrl,
    )],
    ['调试交底资料', briefingFile(
      info?.debugProjectList || (/^https?:\/\//i.test(info?.debugProjectListUrl || '') ? '点击查看文档' : null),
      info?.debugProjectListUrl,
    )],
    ['关联子系统', info?.subsystemDetails?.length
      ? <SubsystemParkCodeList items={info.subsystemDetails} />
      : info?.subsystems?.join('、')],
  ];

  const summaryFields = new Set(['工单号', '项目名称', '服务地址', '预期施工开始时间']);
  const optionalFields = new Set([
    '运营方/管理方', '服务等级', '创建时间', '预期施工开始时间', '预期施工结束时间',
    '销售合同', '合同名称', '销售员',
    '施工服务商', '调试服务商', '协助调试服务商', '施工清单', '施工交底资料', '调试交底资料', '关联子系统',
  ]);
  const displayedRows = rows.filter(([label, value]) =>
    isDeliveryFieldVisible(label, info ?? {}) &&
    !(compact && summaryFields.has(label)) &&
    !(optionalFields.has(label) && (value === null || value === undefined || value === '')),
  );
  return (
    <section className={compact ? 'work-details space-y-4' : 'work-details space-y-4 rounded-xl border bg-background p-4'}>
      {!compact && <h2 className="font-semibold">工单详情</h2>}
      <dl className="divide-y">
        {displayedRows.map(([label, value]) => (
          <div key={label} data-detail-field={label} className="grid gap-1 py-3 text-sm min-[360px]:grid-cols-[120px_minmax(0,1fr)]">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words">{value === '' || value === null || value === undefined ? (label === '项目名称' ? '尚未关联项目' : '—') : value}</dd>
          </div>
        ))}
      </dl>
      {!!info?.materialRows?.length && <section className="space-y-2 border-t pt-4" aria-label="物料清单">
        <h3 className="font-medium">物料清单</h3>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr><th className="p-2 font-medium">服务物料编码</th><th className="p-2 font-medium">物料清单</th></tr></thead>
          <tbody>{info.materialRows.map((row, index) => <tr key={index} className="border-t">
            <td className="p-2">{row.serviceMaterialCode || '—'}</td><td className="whitespace-pre-wrap break-words p-2">{row.materialList}</td>
          </tr>)}</tbody>
        </table></div>
      </section>}
      <section className="space-y-3 border-t pt-4">
        <h3 className="font-medium">已提交记录</h3>
        {info?.records?.length ? (
          <ul className="space-y-3">
            {info.records.map(({ label, submittedAt, files }) => (
              <li key={label} className="space-y-2 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span>{label}</span>
                  {submittedAt && <time className="text-xs text-muted-foreground" dateTime={submittedAt}>{formatDateTime(submittedAt)}</time>}
                </div>
                {files.map(({ name, url }, index) => (
                  <TicketAttachment key={index} name={name} url={url} />
                ))}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">暂无已提交记录</p>}
      </section>
    </section>
  );
}
