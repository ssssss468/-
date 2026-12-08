export interface LicenseItem {
  id: string;
  project_name: string;
  apply_type: string;
  apply_user: string;
  apply_time: string;
  remark: string;
  apply_status: string;
  license_code?: string;
}
export interface LicenseList {
  items: LicenseItem[];
  total: number;
}
export interface LicenseConfiguration {
  readConfigured: boolean;
  writesEnabled: false;
  message: string;
}
export interface LicenseOptionData {
  apply_type: string[];
  resign_source: string[];
  software_type: Array<{ id: number; name: string }>;
  resign_type: string[];
  func_list: string[];
  is_dealer: boolean;
}
export const LICENSE_MPGS_OPTIONS = [
  'MPGS（基础、3D寻车）',
  'MPGS-V2(高位枪版)',
  'MPGS-V3(室外版)',
].map((label, index) => ({ label, value: index + 1 }));
export const LICENSE_CLOUD_OPTIONS = [
  '云门禁B-ACMS_C（＜2000人、＜10台）',
  '云门禁B-ACMS_C/IMD（付费，4000人，30台）',
  '云门禁B-ACMS_C/AVC（付费，6000人，50台）',
  '云门禁B-ACMS_C/PRO（付费，人数、设备不限）',
].map((label, index) => ({ label, value: index + 1 }));
export const LICENSE_EXPIRY_OPTIONS = [
  { label: '限时', value: 0 },
  { label: '永久', value: -1 },
];
export const LICENSE_BRAND_OPTIONS = ['艾科', '中性', '其他'].map((label, index) => ({
  label,
  value: index + 1,
}));
export const LICENSE_DAY_OPTIONS = [
  { label: '7天', value: 7 },
  { label: '15天', value: 15 },
  { label: '30天', value: 30 },
  { label: '大于30天', value: 60 },
];
/** Exact predicates from reference submitLicenseApply.vue, not inferred from software labels. */
export function licenseVisibility(
  apply: number,
  software?: number,
  expiry?: number,
  brand?: number,
) {
  return {
    mpgs: [0, 1].includes(apply) && software === 1,
    cloud: [0, 1].includes(apply) && software === 8,
    registration: [0, 4].includes(apply),
    specialRegistration: apply === 1,
    brand: apply === 0,
    otherBrand: apply === 0 && brand === 3,
    expiry: [0, 4].includes(apply),
    dateRange: [0, 4].includes(apply) && expiry === 0,
    mac: [0, 1, 4].includes(apply) && [0, 1, 10, 12].includes(software ?? -1),
    projectNumber: apply !== 2 && software === 5,
    projectSerial: apply !== 2 && software === 6,
    channels: apply !== 2 && [2, 11].includes(software ?? -1),
    days: apply === 1,
  };
}
