import ContractResponsibilitiesPanel from './ContractResponsibilitiesPanel';

export default function ResponsibilityLedgerPage() {
  return <div className="business-page">
    <div className="page-heading"><h1>服务责任档案</h1>
      <div className="heading-actions"><span className="edition-tag">只读</span></div>
    </div>
    <ContractResponsibilitiesPanel />
  </div>;
}
