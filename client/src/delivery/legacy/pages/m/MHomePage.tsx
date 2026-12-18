import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@client/src/delivery/legacy/components/ui/tabs';
import { StaffSelector } from './components/StaffSelector';
import { TicketList } from './components/TicketList';
import { useCurrentStaff } from './hooks';

const PENDING_STATUSES = ['pending_accept'];
const ACTIVE_STATUSES = [
  'pending_subsystem',
  'pending_debug_approval',
  'pending_debugging',
  'pending_internal_acceptance',
  'pending_construction',
  'pending_customer_acceptance',
  'accepted',
  'appointed',
  'in_progress',
];

const MHomePage = () => {
  const { staffs, staffId, selectStaff, isLoading, isError } = useCurrentStaff();
  const [tab, setTab] = useState<string>('active');

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col bg-muted/40">
      <header className="bg-background px-4 pb-3 pt-5 shadow-sm">
        <h1 className="text-lg font-semibold tracking-tight">现场服务</h1>
        <p className="mt-1 text-xs text-muted-foreground">施工 · 调试 · 售后移动工作台</p>
        <div className="mt-3">
          <StaffSelector
            staffs={staffs}
            staffId={staffId}
            isLoading={isLoading}
            isError={isError}
            onSelect={selectStaff}
          />
        </div>
      </header>
      <main className="flex-1 px-4 pb-8 pt-3">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="w-full">
            <TabsTrigger value="pending">待接单</TabsTrigger>
            <TabsTrigger value="active">进行中</TabsTrigger>
          </TabsList>
          <TabsContent value="pending" className="mt-3">
            <TicketList
              staffId={staffId}
              statuses={PENDING_STATUSES}
              listKey="pending"
              staffsLoading={isLoading}
            />
          </TabsContent>
          <TabsContent value="active" className="mt-3">
            <TicketList
              staffId={staffId}
              statuses={ACTIVE_STATUSES}
              listKey="active"
              staffsLoading={isLoading}
            />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default MHomePage;
