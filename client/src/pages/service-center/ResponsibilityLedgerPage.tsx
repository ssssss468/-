import ContractResponsibilitiesPanel from './ContractResponsibilitiesPanel';
import { useService } from './service-context';

export default function ResponsibilityLedgerPage() {
  const { metadata } = useService();
  return <div className="business-page">
    <div className="page-heading"><h1>服务责任档案</h1>
      <div className="heading-actions"><span className="edition-tag">{metadata?.responsibilityBatchCreatesEnabled ? '可新增批次' : '只读'}</span></div>
    </div>
    <ContractResponsibilitiesPanel />
  </div>;
}
