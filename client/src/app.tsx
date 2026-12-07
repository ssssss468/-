import { Route, Routes } from 'react-router-dom';
import NotFound from './pages/NotFound/NotFound';
import ServiceCenterApp from './pages/service-center/ServiceCenterApp';
import RecordsPage from './pages/service-center/RecordsPage';
import ProjectDetailPage from './pages/service-center/ProjectDetailPage';
import ResponsibilityLedgerPage from './pages/service-center/ResponsibilityLedgerPage';
import GridDirectoryPage from './pages/service-center/GridDirectoryPage';
import PermissionsPage from './pages/service-center/PermissionsPage';
import WorkArchivePage from './pages/service-center/WorkArchivePage';
import WorkOrdersPage from './pages/service-center/WorkOrdersPage';
import DirectoryDetailPage from './pages/service-center/DirectoryDetailPage';
import { Navigate } from 'react-router-dom';

const RoutesComponent = () => {
  return (
    <Routes>
      <Route path="my-work-orders" element={<WorkOrdersPage />} />
      <Route path="my-work-orders/schedule" element={<Navigate to="/my-work-orders" replace />} />
      <Route path="my-work-orders/:id/project" element={<WorkOrdersPage />} />
      <Route path="my-work-orders/:id" element={<WorkOrdersPage />} />
      <Route path="work-orders" element={<WorkOrdersPage />} />
      <Route path="work-orders/:id" element={<WorkOrdersPage />} />
      <Route element={<ServiceCenterApp />}>
        <Route index element={null} />
        <Route path="work-archive" element={<WorkArchivePage />} />
        <Route path="work-archive/:id" element={<WorkArchivePage />} />
        <Route path="permissions" element={<PermissionsPage />} />
        <Route path="projects" element={<RecordsPage projects />} />
        <Route path="projects/:id" element={<ProjectDetailPage />} />
        <Route path="responsibilities" element={<ResponsibilityLedgerPage />} />
        <Route path="directory/grids" element={<GridDirectoryPage />} />
        <Route path="directory/:entity/:id" element={<DirectoryDetailPage />} />
        <Route path="directory/partyRelations" element={<Navigate to="/projects" replace />} />
        <Route path="directory/contactRelations" element={<Navigate to="/projects" replace />} />
        <Route path="directory/:entity" element={<RecordsPage />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

export default RoutesComponent;
