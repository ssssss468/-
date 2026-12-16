import { useState } from 'react';

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@client/src/delivery/legacy/components/ui/tabs';
import { ContactsSection } from './ContactsSection';
import { ContractsSection } from './ContractsSection';
import { CustomersSection } from './CustomersSection';
import { DevicesSection } from './DevicesSection';
import GridDirectoryPage from '@/pages/service-center/GridDirectoryPage';
import { ProvidersSection } from './ProvidersSection';
import { StaffsSection } from './StaffsSection';

const ARCHIVE_TABS = [
  { value: 'customers', label: '客户' },
  { value: 'contacts', label: '联系人' },
  { value: 'contracts', label: '商机 / 合同' },
  { value: 'devices', label: '设备台账' },
  { value: 'grids', label: '服务网格' },
  { value: 'staffs', label: '人员档案' },
  { value: 'providers', label: '服务商' },
] as const;

const ArchivesPage = () => {
  const [activeTab, setActiveTab] = useState<string>('customers');

  return (
    <div className="mx-auto max-w-5xl p-8">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">档案管理</h1>
        <p className="text-sm text-muted-foreground">
          客户、联系人、商机合同、设备、人员与服务商档案，服务网格由CRM统一维护
        </p>
      </header>
      <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-6">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
          {ARCHIVE_TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="customers" className="mt-5">
          <CustomersSection />
        </TabsContent>
        <TabsContent value="contacts" className="mt-5">
          <ContactsSection />
        </TabsContent>
        <TabsContent value="contracts" className="mt-5">
          <ContractsSection />
        </TabsContent>
        <TabsContent value="devices" className="mt-5">
          <DevicesSection />
        </TabsContent>
        <TabsContent value="grids" className="mt-5">
          <GridDirectoryPage />
        </TabsContent>
        <TabsContent value="staffs" className="mt-5">
          <StaffsSection />
        </TabsContent>
        <TabsContent value="providers" className="mt-5">
          <ProvidersSection />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ArchivesPage;
