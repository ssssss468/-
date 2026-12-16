/** Explicit legacy aliases only. Solution labels never determine a software system. */
export const SOFTWARE_SYSTEM_CATEGORIES: Record<string, string> = {
  停车收费系统: '0',
  车位引导系统: '1',
  路边停车系统: '2',
  人行门禁系统: '3',
};
const softwareSystems: Record<string, string> = {
  智汇云: '停车收费系统', ACMS: '停车收费系统', 智泊云: '停车收费系统',
  MQTT: '停车收费系统', 'MQTT/嵌入式': '停车收费系统', 充电平台: '停车收费系统',
  汇泽云: '停车收费系统', 通通系统: '停车收费系统',
  定制固件三方系统: '停车收费系统', 定制固定三方系统: '停车收费系统',
  TCP对接: '停车收费系统', TCP对接三方系统: '停车收费系统',
  SDK对接: '停车收费系统', SDK对接三方系统: '停车收费系统',
  MPGS: '车位引导系统', 'PGS-SCS': '车位引导系统', PGS: '车位引导系统',
  P600: '车位引导系统', P500: '车位引导系统',
  RPMS: '路边停车系统', 全域管理平台: '路边停车系统',
  城市诱导: '路边停车系统', 城市诱导系统: '路边停车系统',
  门禁系统: '人行门禁系统', 本地门禁: '人行门禁系统',
  '门禁系统/本地门禁': '人行门禁系统', 云门禁: '人行门禁系统',
};
export function softwareSystemForType(softwareType: string): string | undefined {
  return softwareSystems[softwareType.trim().replace(/\s+/g, '')];
}
export function softwareSystemPhotoCategories(system: string, softwareType: string) {
  const explicit = system.trim();
  const inferred = softwareSystemForType(softwareType);
  const softwareSystem = explicit || inferred || '';
  const missingFields: string[] = [];
  if (!softwareSystem) missingFields.push('软件系统待补齐，软件类型无法确定分类');
  else if (!SOFTWARE_SYSTEM_CATEGORIES[softwareSystem]) missingFields.push('软件系统未支持：' + softwareSystem);
  if (explicit && inferred && inferred !== explicit) missingFields.push('软件类型与软件系统不一致，请核实档案');
  return {
    softwareSystem,
    photoCategories: missingFields.length ? [] : [SOFTWARE_SYSTEM_CATEGORIES[softwareSystem]],
    missingFields,
  };
}
