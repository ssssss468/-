import { subsystemChannelVisible } from '../subsystem-management';
import type { DebuggingDraft } from './debugging-execution';
import type { DeliverySubsystem } from './delivery-fields';
import { subsystemPhotoRules } from './subsystem-association';

// A null count keeps the original field names for historical orders and unnumbered systems.
export function deviceGroups(system: DeliverySubsystem) {
  const { rules } = subsystemPhotoRules(system);
  const count = system.channelCount ?? 0;
  const numbered = subsystemChannelVisible(system.softwareSystem || system.productType) &&
    Number.isInteger(count) && count > 0 && count <= 1000;
  return Array.from({ length: numbered ? count : 1 }, (_, index) => {
    const suffix = numbered ? ':channel:' + (index + 1) : '';
    return {
      title: numbered ? '通道 ' + (index + 1) : '',
      valueKey: numbered ? 'subsystem:' + system.id + suffix : '',
      photos: rules.map(rule => ({ ...rule, fileKey: 'sub:' + system.id + suffix + ':' + rule.key,
        requirement: numbered && rule.key === 'deviceFront' ? '正对本通道设备拍摄起杆、落杆状态各一张，铭牌清晰可辨。' :
          numbered && rule.key === 'deviceSide' ? '本通道设备左右两侧各拍摄两张 45° 照片，确保设备完整入镜、标识清晰。' : rule.requirement,
      })),
    };
  });
}

export function deviceGroupErrors(group: ReturnType<typeof deviceGroups>[number], draft: DebuggingDraft) {
  const errors: string[] = [];
  if (group.valueKey && !draft.values[group.valueKey]?.trim()) errors.push('调试说明');
  for (const rule of group.photos) {
    const count = draft.files[rule.fileKey]?.length ?? 0;
    if ((rule.required && count < rule.min) || count > rule.max) errors.push(rule.name + ' ' + (rule.min === rule.max ? rule.min : rule.min + '–' + rule.max) + '份');
  }
  return errors;
}
