import StaffBindingsTab from './StaffBindingsTab';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@client/src/delivery/legacy/components/ui/tabs';

import ParamsTab from './ParamsTab';
import RolesTab from './RolesTab';

const SettingsPage = () => {
  return (
    <div className="mx-auto max-w-5xl p-8">
      <h1 className="text-xl font-semibold tracking-tight">系统设置</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        业务参数与角色成员管理
      </p>

      <Tabs defaultValue="params" className="mt-6">
        <TabsList>
          <TabsTrigger value="params">业务参数</TabsTrigger>
          <TabsTrigger value="bindings">执行人员账号绑定</TabsTrigger>
          <TabsTrigger value="roles">角色成员</TabsTrigger>
        </TabsList>
        <TabsContent value="params" className="mt-4">
          <ParamsTab />
        </TabsContent>
        <TabsContent value="roles" className="mt-4">
          <RolesTab />
        </TabsContent>
        <TabsContent value="bindings"><StaffBindingsTab /></TabsContent>
      </Tabs>
    </div>
  );
};

export default SettingsPage;
