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

/** 已确认的调试交底资料文件链接。来源分组尚未提供有效记录前保持为空，不得复用施工清单。 */
export const DEBUG_BRIEFING_FILES = [] as const;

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
