export { UserSelect } from '@client/src/delivery/legacy/components/business-ui/user-select/user-select';
export type {
  User,
  UserSelectProps,
  UserSelectValue,
  UserSelectItemValue as UserValue,
  ValueType,
} from '@client/src/delivery/legacy/components/business-ui/user-select/types';
export {
  extractIdsFromValue,
  isUnregisteredExternalContact,
} from '@client/src/delivery/legacy/components/business-ui/user-select/utils';
export {
  searchUsers,
  convertExternalContact,
  type AccountType,
  type SearchUsersParams,
} from '@client/src/delivery/legacy/components/business-ui/api/users/service';
export {
  useUsersByIds,
  clearUserCache,
  userQueries,
} from '@client/src/delivery/legacy/components/business-ui/api/users/queries';
export { ItemPill } from '@client/src/delivery/legacy/components/business-ui/entity-combobox/item-pill';
export {
  UserPill,
  type UserPillProps,
} from '@client/src/delivery/legacy/components/business-ui/user-select/user-pill';
