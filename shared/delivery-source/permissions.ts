export const DELIVERY_PERMISSIONS = [
  {
    code: 'delivery_construction:view_all',
    group: '施工',
    label: '查看全部施工工单',
    description: '只读可见所有人的施工工单；本人被指派的仍可正常办理',
  },
  {
    code: 'delivery_construction:review',
    group: '施工',
    label: '施工工单审核',
    description: '可审核（通过/驳回）他人提交的施工回单',
  },
  {
    code: 'delivery_construction:transfer',
    group: '施工',
    label: '施工工单转派',
    description: '可将施工任务转派给其他施工人员或服务商',
  },
  {
    code: 'delivery_construction:execute_any',
    group: '施工',
    label: '办理他人施工工单',
    description: '可直接办理他人的施工任务、填写回单',
  },
  {
    code: 'delivery_debugging:view_all',
    group: '调试',
    label: '查看全部调试工单',
    description: '只读可见所有人的调试工单',
  },
  {
    code: 'delivery_debugging:execute_any',
    group: '调试',
    label: '直接办理他人调试工单',
    description: '可代办他人的调试任务，提交后不推送内部审核',
  },
  {
    code: 'delivery_debugging:transfer',
    group: '调试',
    label: '调试工单转派',
    description: '可将调试任务转派给其他调试人员或服务商',
  },
  {
    code: 'delivery_debugging:review',
    group: '调试',
    label: '调试工单内部审核',
    description: '可审核（通过/驳回）外派调试服务商提交的调试回单',
  },
  {
    code: 'delivery_debugging:external_view',
    group: '外部调试',
    label: '外部服务商调试工单可见',
    description: '可见调试服务商（含协助调试）为外部服务商的调试工单',
  },
  {
    code: 'delivery_debugging:external_execute',
    group: '外部调试',
    label: '办理外部服务商调试工单',
    description: '可直接办理外部服务商的调试任务、填写回单',
  },
  {
    code: 'delivery_debugging:external_review',
    group: '外部调试',
    label: '审核外部服务商调试工单',
    description: '可审核外部服务商提交的调试回单',
  },
  {
    code: 'delivery_debugging:external_transfer',
    group: '外部调试',
    label: '转派外部服务商调试工单',
    description: '可将外部服务商的调试任务转派给其他调试人员或服务商',
  },
] as const;

export type DeliveryPermissionCode = (typeof DELIVERY_PERMISSIONS)[number]['code'];

export const DELIVERY_PERMISSION_CODES: readonly string[] = DELIVERY_PERMISSIONS.map(
  item => item.code,
);

export function isDeliveryPermissionCode(value: string): value is DeliveryPermissionCode {
  return (DELIVERY_PERMISSION_CODES as readonly string[]).includes(value);
}

export interface DeliveryRoleSummary {
  id: string;
  code: string;
  name: string;
  builtin: boolean;
  remark: string;
  permissionCodes: string[];
}

export interface DeliveryRoleMember {
  staffId: string;
  staffNo: string;
  name: string;
  phone: string | null;
  staffType: string;
  providerId: string | null;
  providerName: string | null;
  status: string;
}
