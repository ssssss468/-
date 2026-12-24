import ConstructionReviewPage from './delivery/ConstructionReviewPage';
import DebuggingReviewPage from './delivery/DebuggingReviewPage';
import DebuggingTransferPage from './delivery/DebuggingTransferPage';
import DebuggingBriefingPage from './delivery/DebuggingBriefingPage';
import DebuggingAssistAssignmentPage from './delivery/DebuggingAssistAssignmentPage';
import DebuggingAssistTriggerPage from './delivery/DebuggingAssistTriggerPage';

import ProviderAssignmentPage from './delivery/ProviderAssignmentPage';

import MobileDeliveryHomePage from './delivery/MobileDeliveryHomePage';
import MobileClientEntryPage from './delivery/MobileClientEntryPage';
import MyCreatedTicketsPage from './delivery/MyCreatedTicketsPage';

import ProjectAssociationPage,{AssociationSettings} from './delivery/ProjectAssociationPage';
import DeliveryOrdersPage from './delivery/DeliveryOrdersPage';
import DeliveryProjectSummary from './delivery/DeliveryProjectSummary';
import DeliveryDetail from './delivery/legacy/pages/ticket-detail/TicketDetailPage';
import DeliveryMobile from './delivery/legacy/pages/m/MyWorkPage';
import DeliveryLegacyMobile from './delivery/legacy/pages/m/MTicketPage';
import DeliveryReview from './delivery/legacy/pages/m/ReviewScenesPage';
import DeliveryCustomerAcceptance from './delivery/legacy/pages/m/ConstructionAcceptancePage';
import DeliveryDebugAcceptance from './delivery/legacy/pages/m/DebuggingAcceptancePage';
import DeliveryLicenseMobile from './delivery/legacy/pages/m/licenses/LicenseMobilePage';
import DeliveryArchives from './delivery/legacy/pages/archives/ArchivesPage';
import DeliverySubsystems from './delivery/legacy/pages/subsystems/SubsystemsPage';
import DeliveryLicenses from './delivery/legacy/pages/licenses/LicensePage';
import { Suspense, type ReactElement } from 'react';
import { Route, Routes } from 'react-router-dom';
import NotFound from './pages/NotFound/NotFound';
import ServiceCenterApp from './pages/service-center/ServiceCenterApp';
import RecordsPage from './pages/service-center/RecordsPage';
import ProjectDetailPage from './pages/service-center/ProjectDetailPage';
import ResponsibilityLedgerPage from './pages/service-center/ResponsibilityLedgerPage';
import GridDirectoryPage from './pages/service-center/GridDirectoryPage';
import PermissionsPage from './pages/service-center/PermissionsPage';
import CommonEntriesPage from './pages/service-center/CommonEntriesPage';
import WorkArchivePage from './pages/service-center/WorkArchivePage';
import WorkOrdersPage from './pages/service-center/WorkOrdersPage';
import DirectoryDetailPage from './pages/service-center/DirectoryDetailPage';
import ProviderDetailPage from './pages/service-center/ProviderDetailPage';
import { Navigate } from 'react-router-dom';
import { Skeleton } from '@client/src/components/ui/skeleton';
import H5LoadingIndicator from './delivery/legacy/pages/m/components/H5LoadingIndicator';

function PageFallback() {
  return (
    <div className="grid gap-4 p-4 md:p-6" aria-busy="true">
      <Skeleton className="h-7 w-40" />
      <Skeleton className="h-5 w-80" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

function page(element: ReactElement) {
  return <Suspense fallback={<PageFallback />}>{element}</Suspense>;
}

const RoutesComponent = () => {
  return (
    <>
      <H5LoadingIndicator />
      <Routes><Route path="delivery/construction-review/:id" element={<ConstructionReviewPage/>}/>
      <Route path="delivery/debugging-review/:id" element={<DebuggingReviewPage/>}/>
      <Route path="delivery/debugging-assist/:id/:requestId" element={<DebuggingAssistAssignmentPage/>}/>
      <Route path="delivery/debugging-assist" element={<DebuggingAssistTriggerPage/>}/>
      <Route path="delivery/debugging-transfer/:id/:requestId" element={<DebuggingTransferPage/>}/>
      <Route path="delivery/debugging-briefing/:id" element={<DebuggingBriefingPage/>}/>
      <Route path="delivery/m" element={<DeliveryMobile/>}/>
      <Route path="delivery/m/license" element={<DeliveryLicenseMobile/>}/>
      <Route path="delivery/m/start" element={<MobileClientEntryPage/>}/>
      <Route path="delivery/m/mine" element={<MyCreatedTicketsPage/>}/>
      <Route path="delivery/m/mine/:id" element={<DeliveryDetail mobileBackTo="/delivery/m/mine"/>}/>
      <Route path="delivery/m/create" element={<MobileDeliveryHomePage initialCreate/>}/>
      <Route path="delivery/m/home" element={<MobileDeliveryHomePage/>}/>
      <Route path="delivery/m/work/:id" element={<DeliveryMobile/>}/>
      <Route path="delivery/m/tickets/:id" element={<DeliveryLegacyMobile/>}/>
      <Route path="delivery/m/review" element={<DeliveryReview/>}/>
      <Route path="delivery/construction-acceptance/:id/:token" element={<DeliveryCustomerAcceptance/>}/>
      <Route path="delivery/m/debugging-acceptance/:id/:token" element={<DeliveryDebugAcceptance/>}/>
      <Route path="my-work-orders" element={<WorkOrdersPage />} />
      <Route path="my-work-orders/schedule" element={<Navigate to="/my-work-orders" replace />} />
      <Route path="my-work-orders/:id/project" element={<WorkOrdersPage />} />
      <Route path="my-work-orders/:id" element={<WorkOrdersPage />} />
      <Route path="work-orders" element={<WorkOrdersPage />} />
      <Route path="work-orders/:id" element={<WorkOrdersPage />} />
      <Route element={<ServiceCenterApp />}>
        <Route path="delivery/provider-assignment/:id" element={<ProviderAssignmentPage/>}/>
        <Route path="delivery/associate/:id" element={<ProjectAssociationPage/>}/>
        <Route path="delivery/association-settings" element={<AssociationSettings/>}/>
        <Route path="delivery/tickets/delivery" element={<DeliveryOrdersPage/>}/>
        <Route path="delivery/tickets/:id" element={<DeliveryDetail/>}/>
        <Route path="delivery/projects/:id" element={<DeliveryProjectSummary/>}/>
        <Route path="delivery/review-scenes" element={<DeliveryReview pc/>}/>
        <Route path="delivery/archives" element={<DeliveryArchives/>}/>
        <Route path="delivery/subsystems" element={<DeliverySubsystems/>}/>
        <Route path="delivery/licenses" element={<DeliveryLicenses/>}/>
        <Route index element={null} />
        <Route path="common-entries" element={<CommonEntriesPage />} />
        <Route path="work-archive" element={<WorkArchivePage />} />
        <Route path="work-archive/:id" element={<WorkArchivePage />} />
        <Route path="permissions" element={<PermissionsPage />} />
        <Route path="projects" element={<RecordsPage projects />} />
        <Route path="projects/:id" element={<ProjectDetailPage />} />
        <Route path="responsibilities" element={<ResponsibilityLedgerPage />} />
        <Route path="directory/grids" element={<GridDirectoryPage />} />
        <Route path="directory/providers/:id" element={<ProviderDetailPage />} />
        <Route path="directory/:entity/:id" element={<DirectoryDetailPage />} />
        <Route path="directory/partyRelations" element={<Navigate to="/projects" replace />} />
        <Route path="directory/contactRelations" element={<Navigate to="/projects" replace />} />
        <Route path="directory/:entity" element={<RecordsPage />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
    </>
  );
};

export default RoutesComponent;

