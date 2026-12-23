import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { briefingFile } from '../../../../BriefingFile';
import { resolveConstructionBriefingFiles, resolveDebugBriefingFiles } from '@shared/delivery-source/delivery-fields';
import { DELIVERY_NODE_LABELS, type DeliveryNode } from '@shared/delivery-source/api.interface';
import type { DeliveryTicketDisplayStatus } from '@shared/delivery-source/node-status';
import { isExternalWorkDetailField, type MobileWorkInfo } from '@shared/delivery-source/mobile-work-info';
import { isDeliveryFieldVisible, deliveryRequirementVisibility } from '@shared/delivery-source/requirement-visibility';
import { TicketAttachment } from '../../ticket-detail/TicketAttachment';
import { detailDate as formatDateTime } from '@shared/delivery-source/readonly-details';
import SubsystemParkCodeList from '../../../../SubsystemParkCodeList';
import { UserDisplay } from '../../../components/business-ui/user-display';
import DeliveryReadonlyDetails from '../../../../DeliveryReadonlyDetails';
import DeliveryProviderFields from '../../../../DeliveryProviderFields';

interface WorkDetails {
  id: string;
  ticketNo: string;
  createdAt?: string;
  projectName: string | null;
  serviceAddress: string | null;
  info?: MobileWorkInfo;
  context: { title: string; status: string; displayStatus?: DeliveryTicketDisplayStatus; currentNode: DeliveryNode | null };
}

export default function WorkInfoDetails({ work, compact = false, showRecords = true, allowProjectAction = false }: { work: WorkDetails; compact?: boolean; showRecords?: boolean; allowProjectAction?: boolean }) {
  const { info, context } = work;
  const externalRestricted = !!info?.externalRestricted;
  const constructionBriefings = resolveConstructionBriefingFiles({
    constructionProjectLists: info?.constructionProjectLists,
    constructionProjectList: info?.constructionProjectList,
    constructionProjectListUrl: info?.constructionProjectListUrl,
  });
  const debugBriefings = resolveDebugBriefingFiles({
    debugProjectLists: info?.debugProjectLists,
    debugProjectList: info?.debugProjectList,
    debugProjectListUrl: info?.debugProjectListUrl,
  });
  const rows: [string, ReactNode][] = [
    ['工单号', work.ticketNo],
    ['创建时间', work.createdAt ? formatDateTime(work.createdAt) : null],
    ['工单标题', context.title],
    ['工单状态', context.displayStatus?.label],
    ['当前节点', context.currentNode ? DELIVERY_NODE_LABELS[context.currentNode] : null],
    ['项目名称', work.projectName || '尚未关联项目'],
    ['销售合同', info?.contractNo],
    ['合同名称', info?.contractName],
    ['销售员', info?.salesName || (info?.salesUserId
      ? info.salesName === undefined ? <UserDisplay value={[info.salesUserId]} size="small"/> : '人员姓名暂不可用'
      : null)],
    ['服务地址', work.serviceAddress],
    ['项目负责人', info?.projectManagerName],
    ['运营/使用方', info?.operatorInfo],
    ['现场联系人', info?.parkingContact],
    ['现场联系人联系方式', info?.parkingContactPhone],
    ['服务等级', info?.serviceLevel],
    ['施工要求', info?.constructionRequirement],
    ['调试要求', info?.debugRequirement],
    ['验收要求', info?.acceptanceRequirement],
    ['预期施工开始时间', info?.plannedConstructionStart ? formatDateTime(info.plannedConstructionStart) : null],
    ['预期施工结束时间', info?.plannedConstructionEnd ? formatDateTime(info.plannedConstructionEnd) : null],
    ['施工服务商', info?.constructionStaffName],
    ['施工队', info?.constructionTeamName],
    ['施工服务商联系方式', info?.constructionContactPhone],
    ['调试服务商', info?.debugStaffName],
    ['调试队', info?.debugExternal ? info.debugTeamName : null],
    ['调试服务商联系方式', info?.debugExternal ? info.debugContactPhone : null],
    ['协助调试服务商', info?.assistDebugStaffName],
    ['施工清单', info?.constructionChecklistUrl
      ? <TicketAttachment url={info.constructionChecklistUrl} name="点击查看文档" /> : null],
    ['施工交底资料', constructionBriefings.length
      ? constructionBriefings.map((file, index) => (
          <span key={index} className="block">{briefingFile(file.name, file.url)}</span>
        ))
      : null],
    ['调试交底资料', debugBriefings.length
      ? debugBriefings.map((file, index) => (
          <span key={index} className="block">{briefingFile(file.name, file.url)}</span>
        ))
      : null],
    ...(!(externalRestricted && info?.debugExternal) ? [['关联子系统', info?.subsystemDetails?.length
      ? <SubsystemParkCodeList items={info.subsystemDetails} />
      : info?.subsystems?.join('、')] as [string, ReactNode]] : []),
  ];

  const summaryFields = new Set(['工单号', '项目名称', '服务地址', '预期施工开始时间']);
  const optionalFields = new Set([
    '运营/使用方', '服务等级', '创建时间', '预期施工开始时间', '预期施工结束时间',
    '销售合同', '合同名称', '销售员',
    '施工服务商', '施工队', '施工服务商联系方式', '调试服务商', '调试队', '调试服务商联系方式', '协助调试服务商', '施工清单', '施工交底资料', '调试交底资料', '关联子系统',
  ]);
  const displayedRows = rows.filter(([label, value]) =>
    isDeliveryFieldVisible(label, info ?? {}) &&
    !(externalRestricted && !isExternalWorkDetailField(label)) &&
    !(compact && summaryFields.has(label)) &&
    !(externalRestricted && optionalFields.has(label) && (value === null || value === undefined || value === '')),
  );
  const providerVisibility = deliveryRequirementVisibility({
    constructionRequirement: info?.constructionRequirement,
    debugRequirement: info?.debugRequirement,
  });
  const providerSection = !externalRestricted && info &&
    (providerVisibility.construction || providerVisibility.debugging) ? (
    <section aria-label="服务商信息" className="min-w-0 space-y-3 rounded-xl border bg-background p-4">
      <h3 className="text-sm font-semibold">服务商信息</h3>
      <DeliveryProviderFields
        visible={providerVisibility}
        names={info}
        constructionChecklistUrl={info.constructionChecklistUrl}
        constructionBriefings={constructionBriefings}
        debugBriefings={debugBriefings}
        showBriefings
        stacked
      />
    </section>
  ) : null;
  const providerHideKeys = [
    'constructionStaffName', 'constructionTeamName', 'constructionContactPhone',
    'debugStaffName', 'debugTeamName', 'debugContactPhone', 'assistDebugStaffName',
    'constructionChecklist', 'constructionBriefing', 'debugBriefing',
  ];
  return (
    <section className={compact ? 'work-details min-w-0 space-y-4' : 'work-details min-w-0 space-y-4 rounded-xl border bg-background p-4'}>
      {!compact && <h2 className="font-semibold">工单详情</h2>}
      {info?.readonlyDetails ? (
        <div className="space-y-3">
          <DeliveryReadonlyDetails details={info.readonlyDetails} hideMaterials={externalRestricted} afterBasicInfo={providerSection} allowProjectNavigation={!externalRestricted} hideKeys={[
            ...(compact ? ['ticketNo', 'projectName', 'serviceAddress', 'plannedConstructionStart'] : []),
            ...(externalRestricted ? (info.debugExternal ? ['subsystems'] : []) : providerHideKeys),
          ]}
            hideEmptyKeys={externalRestricted ? ['contractNo', 'contractName', 'salesName', 'operatorInfo', 'serviceLevel', 'createdAt', 'plannedConstructionStart', 'plannedConstructionEnd', 'constructionStaffName', 'constructionTeamName', 'constructionContactPhone', 'debugStaffName', 'debugTeamName', 'debugContactPhone', 'assistDebugStaffName', 'constructionChecklist', 'constructionBriefing', 'debugBriefing', 'subsystems'] : []} />
          {allowProjectAction && !compact && !externalRestricted && (
            <nav aria-label="项目关联操作" className="border-t pt-3">
              <Link className="text-primary underline" to={`/delivery/associate/${work.id}`}>
                {work.projectName ? '变更项目' : '关联项目'}
              </Link>
            </nav>
          )}
        </div>
      ) : <dl className="divide-y">
        {displayedRows.map(([label, value]) => (
          <div key={label} data-detail-field={label} className="grid gap-1 py-3 text-sm min-[360px]:grid-cols-[120px_minmax(0,1fr)]">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{value || '—'}</dd>

          </div>
        ))}
      </dl>}
      {!info?.readonlyDetails && !externalRestricted && !!info?.materialRows?.length && <section className="space-y-2 border-t pt-4" aria-label="物料清单">
        <h3 className="font-medium">物料清单</h3>
        {info.materialRows.map((row, index) => <div key={index} className="whitespace-pre-wrap break-words text-sm">{row.productType || '—'}　{row.serviceMaterialCode || '—'}　{row.materialList || '—'}　{row.specification || '—'}{row.quantity === null || row.quantity === undefined ? '' : `　数量 ${row.quantity}`}</div>)}
      </section>}
      {showRecords && !externalRestricted && <WorkSubmissionRecords info={info} />}
    </section>
  );
}

export function WorkSubmissionRecords({ info }: { info?: MobileWorkInfo }) {
  return <section aria-label="已提交记录" className="space-y-3 border-t pt-4">
        <h3 className="font-medium">已提交记录</h3>
        {info?.records?.length ? (
          <ul className="space-y-3">
            {info.records.map(({ label, submittedAt, files }) => (
              <li key={label} className="min-w-0 space-y-2 break-words text-sm [overflow-wrap:anywhere]">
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
      </section>;
}
