import { ShieldAlert } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@client/src/delivery/legacy/components/ui/alert';

const AccessDenied = () => (
  <Alert variant="destructive">
    <ShieldAlert className="size-4" />
    <AlertTitle>无权限访问</AlertTitle>
    <AlertDescription>
      当前账号没有系统设置的访问权限，请联系管理员分配「管理员」角色后再试。
    </AlertDescription>
  </Alert>
);

export default AccessDenied;
