import { z } from 'zod';
export const SOFTWARE_SYSTEMS = {
    '停车收费系统': ['智汇云', 'ACMS', '智泊云', 'MQTT', '充电平台', '汇泽云', '通通系统', '定制固定三方系统', 'TCP 对接三方系统', 'SDK 对接三方系统'],
    '车位引导系统': ['MPGS', 'PGS-SCS', 'PGS', 'P600'],
    '路边停车系统': ['RPMS', '全域管理平台', '城市诱导'],
    '人行门禁系统': ['门禁系统 / 本地门禁', '云门禁']
} as const;
export type SoftwareSystem = keyof typeof SOFTWARE_SYSTEMS;
export const subsystemInput = z.object({ name: z.string().trim().min(1), projectId: z.string().uuid(), contractId: z.string().uuid(), productType: z.enum(['停车收费系统', '车位引导系统', '路边停车系统', '人行门禁系统']), systemSoftware: z.string().trim().min(1), authorizationTime: z.string().optional(), parkcode: z.string().trim().optional(), parkingSpaceCount: z.number().int().nonnegative().nullable().optional(), channelCount: z.number().int().nonnegative().nullable().optional() }).superRefine((v, ctx) => {
    const options: readonly string[] = SOFTWARE_SYSTEMS[v.productType];
    if (!options.includes(v.systemSoftware))
        ctx.addIssue({ code: 'custom', path: ['systemSoftware'], message: '所属平台不属于所选软件系统' });
    if (v.productType !== '人行门禁系统' && v.parkingSpaceCount == null)
        ctx.addIssue({ code: 'custom', path: ['parkingSpaceCount'], message: '请填写车位数' });
    if (v.productType === '停车收费系统' && v.channelCount == null)
        ctx.addIssue({ code: 'custom', path: ['channelCount'], message: '请填写通道数' });
});
