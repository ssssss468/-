export type BriefingPurpose = 'construction' | 'debugging';
type BriefingFileEntry = { id: string; name: string; url: string };
export const BRIEFING_PURPOSES: readonly BriefingPurpose[] = ['construction', 'debugging'];

export function isBriefingPurpose(value: string): value is BriefingPurpose {
  return (BRIEFING_PURPOSES as readonly string[]).includes(value);
}

/** 已确认的施工交底资料文件链接。维护文件时更新此清单。 */
export const CONSTRUCTION_BRIEFING_FILES = [
  {
    "id": "智慧停车施工技术交底卡.pdf",
    "name": "智慧停车施工技术交底卡.pdf",
    "url": "https://akeparking.feishu.cn/file/H71dbab2logLABxAGmLchvU5nTe?from=from_copylink"
  },
  {
    "id": "人行门禁施工技术交底卡.pdf",
    "name": "人行门禁施工技术交底卡.pdf",
    "url": "https://akeparking.feishu.cn/file/Oxflbys3CoqLXZxahSXcLUienOU?from=from_copylink"
  },
  {
    "id": "施工现场拍照要求规范V1.0-2026.10.16.pdf",
    "name": "施工现场拍照要求规范V1.0-2026.10.16.pdf",
    "url": "https://akeparking.feishu.cn/file/ICx7brxkcoBzdbxK1u4cRGzSnYf?from=from_copylink"
  },
  {
    "id": "门禁产品施工照片拍照规范_2026.10.23.pdf",
    "name": "门禁产品施工照片拍照规范_2026.10.23.pdf",
    "url": "https://akeparking.feishu.cn/file/P8P3bIsTkozKcdxSa2ecU735nbZ?from=from_copylink"
  }
] as const;

/** 来源为交底资料文档 YkYyd6HPGofCe3xeFc2c3YzrnCd，revision 32，二、调试交底分组。 */
export const DEBUG_BRIEFING_FILES = [
  {
    "id": "视频一体式停车管理系统ACMS调试手册-V5.8.pdf",
    "name": "视频一体式停车管理系统ACMS调试手册-V5.8.pdf",
    "url": "https://akeparking.feishu.cn/file/TUHKbPELXoSwYXxTA7EcImQsnic?from=from_copylink"
  },
  {
    "id": "智汇云系统BEM调试手册-V1.13.pdf",
    "name": "智汇云系统BEM调试手册-V1.13.pdf",
    "url": "https://akeparking.feishu.cn/file/IzbObM7PNoHxyZxCdwnchgoanub?from=from_copylink"
  },
  {
    "id": "门禁系统调试手册-V2.15 (1).pdf",
    "name": "门禁系统调试手册-V2.15 (1).pdf",
    "url": "https://akeparking.feishu.cn/file/AaHUb9R5NoETuTx4jX5ci546nEd?from=from_copylink"
  },
  {
    "id": "云门禁调试说明-简易版 V1.6.pdf",
    "name": "云门禁调试说明-简易版 V1.6.pdf",
    "url": "https://akeparking.feishu.cn/file/DW6tbW8a1oEPCDxr7EkckrtxnxE?from=from_copylink"
  },
  {
    "id": "碧桂园门禁调试文档 V1.0.pdf",
    "name": "碧桂园门禁调试文档 V1.0.pdf",
    "url": "https://akeparking.feishu.cn/file/QnorbO8W7oiIYTxyyDAcHysAnyd?from=from_copylink"
  },
  {
    "id": "华润-门禁设备接入朝昔操作指引及验收指南V1.5.pdf",
    "name": "华润-门禁设备接入朝昔操作指引及验收指南V1.5.pdf",
    "url": "https://akeparking.feishu.cn/file/WeQGbmoIYovoxXxnhUtcVZKanwf?from=from_copylink"
  }
] as const;

export const BRIEFING_FILES_BY_PURPOSE: Record<BriefingPurpose, readonly BriefingFileEntry[]> = {
  construction: CONSTRUCTION_BRIEFING_FILES,
  debugging: DEBUG_BRIEFING_FILES,
};

export const BRIEFING_FILES = [
  ...CONSTRUCTION_BRIEFING_FILES,
  ...DEBUG_BRIEFING_FILES,
] as const;

export function briefingFilesFor(purpose: BriefingPurpose): readonly BriefingFileEntry[] {
  return BRIEFING_FILES_BY_PURPOSE[purpose];
}
