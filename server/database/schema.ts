/* eslint-disable */
/** auto generated, do not edit */
import { sql } from 'drizzle-orm';
import { boolean, date, index, integer, jsonb, numeric, pgTable, text, uniqueIndex, uuid, varchar, customType } from "drizzle-orm/pg-core"

export const customTimestamptz = customType<{
  data: Date;
  driverData: string;
  config: { precision?: number };
}>({
  dataType(config) {
    const precision = typeof config?.precision !== 'undefined'
      ? ` (${config.precision})`
      : '';
    return `timestamptz${precision}`;
  },
  toDriver(value: Date | string | number) {
    if (value == null) return value as any;
    if (typeof value === 'number') return new Date(value).toISOString();
    if (typeof value === 'string') return value;
    if (value instanceof Date) return value.toISOString();
    throw new Error('Invalid timestamp value');
  },
  fromDriver(value: string | Date): Date {
    if (value instanceof Date) return value;
    return new Date(value);
  },
});

export const userProfile = customType<{
  data: string;
  driverData: string;
}>({
  dataType() {
    return 'user_profile';
  },
  toDriver(value: string) {
    return sql`ROW(${value})::user_profile`;
  },
  fromDriver(value: string) {
    const [userId] = value.slice(1, -1).split(',');
    return userId.trim();
  },
});

export type FileAttachment = {
  bucket_id: string;
  file_path: string;
};

export const fileAttachment = customType<{
  data: FileAttachment;
  driverData: string;
}>({
  dataType() {
    return 'file_attachment';
  },
  toDriver(value: FileAttachment) {
    return sql`ROW(${value.bucket_id},${value.file_path})::file_attachment`;
  },
  fromDriver(value: string): FileAttachment {
    const [bucketId, filePath] = value.slice(1, -1).split(',');
    return { bucket_id: bucketId.trim(), file_path: filePath.trim() };
  },
});

export function escapeLiteral(str: string): string {
  return "'" + str.replace(/'/g, "''") + "'";
}

export const userProfileArray = customType<{
  data: string[];
  driverData: string;
}>({
  dataType() {
    return 'user_profile[]';
  },
  toDriver(value: string[]) {
    if (!value || value.length === 0) {
      return sql`'{}'::user_profile[]`;
    }
    const elements = value.map(id => `ROW(${escapeLiteral(id)})::user_profile`).join(',');
    return sql.raw(`ARRAY[${elements}]::user_profile[]`);
  },
  fromDriver(value: string): string[] {
    if (!value || value === '{}') return [];
    const inner = value.slice(1, -1);
    const matches = inner.match(/\([^)]*\)/g) || [];
    return matches.map(m => m.slice(1, -1).split(',')[0].trim());
  },
});

export const fileAttachmentArray = customType<{
  data: FileAttachment[];
  driverData: string;
}>({
  dataType() {
    return 'file_attachment[]';
  },
  toDriver(value: FileAttachment[]) {
    if (!value || value.length === 0) {
      return sql`'{}'::file_attachment[]`;
    }
    const elements = value.map(f =>
      `ROW(${escapeLiteral(f.bucket_id)},${escapeLiteral(f.file_path)})::file_attachment`
    ).join(',');
    return sql.raw(`ARRAY[${elements}]::file_attachment[]`);
  },
  fromDriver(value: string): FileAttachment[] {
    if (!value || value === '{}') return [];
    const inner = value.slice(1, -1);
    const matches = inner.match(/\([^)]*\)/g) || [];
    return matches.map(m => {
      const [bucketId, filePath] = m.slice(1, -1).split(',');
      return { bucket_id: bucketId.trim(), file_path: filePath.trim() };
    });
  },
});

export const dlyPermissionAuditLog = pgTable("dly_permission_audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  action: varchar("action", { length: 32 }).notNull(),
  actorId: varchar("actor_id", { length: 80 }).notNull(),
  actorName: varchar("actor_name", { length: 100 }).notNull(),
  targetUserId: varchar("target_user_id", { length: 80 }),
  targetUserName: varchar("target_user_name", { length: 100 }),
  roleId: varchar("role_id", { length: 160 }),
  roleName: varchar("role_name", { length: 100 }),
  summary: text("summary").notNull(),
  /**
   * @type { addedRoles?: { id: string; label: string }[]; removedRoles?: { id: string; label: string }[]; addedPermissions?: string[]; removedPermissions?: string[]; changedPermissions?: { label: string; before: string; after: string }[] }
   */
  detail: jsonb("detail").notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("dly_idx_permission_audit_created").on(table.createdAt),
  index("dly_idx_permission_audit_action").on(table.action, table.createdAt),
]);

export const dlyDeliveryRolePermission = pgTable("dly_delivery_role_permission", {
  id: uuid("id").primaryKey().defaultRandom(),
  roleId: uuid("role_id").notNull(),
  permissionCode: varchar("permission_code", { length: 64 }).notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("dly_delivery_role_permission_role_id_permission_code_key").on(table.roleId, table.permissionCode),
]);

export const dlyDeliveryRoleMember = pgTable("dly_delivery_role_member", {
  id: uuid("id").primaryKey().defaultRandom(),
  roleId: uuid("role_id").notNull(),
  staffId: uuid("staff_id").notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("dly_delivery_role_member_role_id_staff_id_key").on(table.roleId, table.staffId),
]);

export const dlyDeliveryRole = pgTable("dly_delivery_role", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: varchar("code", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 100 }).notNull(),
  builtin: boolean("builtin").notNull().default(false),
  remark: varchar("remark", { length: 200 }).notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("dly_delivery_role_code_key").on(table.code),
]);

export const serviceReadCache = pgTable("service_read_cache", {
  id: uuid("id").primaryKey().defaultRandom(),
  cacheKey: text("cache_key").notNull().unique(),
  payload: text("payload").notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  uniqueIndex("service_read_cache_cache_key_key").on(table.cacheKey),
  index("archive_age").on(table.updatedAt),
]);

export const serviceWorkRuntime = pgTable("service_work_runtime", {
  id: uuid("id").primaryKey().defaultRandom(),
  cacheKey: text("cache_key").notNull().unique(),
  payload: jsonb("payload").notNull(),
  revision: integer("revision").notNull().default(1),
  ownerId: text("owner_id").notNull(),
  state: text("state").notNull(),
  pending: boolean("pending").notNull().default(false),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  uniqueIndex("service_work_runtime_cache_key_key").on(table.cacheKey),
  // Complex index: CREATE INDEX work_customer ON service_work_runtime USING btree (((payload ->> 'customerId'::text))),
  index("work_owner").on(table.ownerId),
  // Complex index: CREATE INDEX work_project ON service_work_runtime USING btree (((payload ->> 'projectId'::text))),
  index("work_pending").on(table.pending),
]);

export const responsibilitySyncState = pgTable("responsibility_sync_state", {
  id: uuid("id").primaryKey().defaultRandom(),
  jobKey: text("job_key").notNull().unique(),
  kind: text("kind").notNull(),
  fingerprint: text("fingerprint").notNull(),
  payload: text("payload").notNull(),
  result: text("result").notNull(),
  status: text("status").notNull().default('pending'),
  attempts: integer("attempts").notNull().default(0),
  leaseUntil: customTimestamptz("lease_until", { precision: 6 }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  uniqueIndex("responsibility_sync_state_job_key_key").on(table.jobKey),
  index("idx_responsibility_sync_pending").on(table.kind, table.status, table.updatedAt),
]);

export const dlyLicenseApprover = pgTable("dly_license_approver", {
  id: uuid("id").primaryKey().defaultRandom(),
  level: integer("level").notNull(),
  approverUserId: varchar("approver_user_id").notNull(),
  approverName: varchar("approver_name").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  index("dly_idx_license_approver_level").on(table.level),
]);

export const dlyLicenseFlowLog = pgTable("dly_license_flow_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  applyId: uuid("apply_id").notNull(),
  action: varchar("action").notNull(),
  nodeName: varchar("node_name"),
  operatorName: varchar("operator_name"),
  opinion: text("opinion"),
  feishuTaskId: varchar("feishu_task_id"),
  occurredAt: customTimestamptz("occurred_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  index("dly_idx_license_flow_log_apply").on(table.applyId),
]);

export const dlyLicenseApply = pgTable("dly_license_apply", {
  id: uuid("id").primaryKey().defaultRandom(),
  licenseCode: varchar("license_code").notNull().unique(),
  applyTypeCode: integer("apply_type_code").notNull(),
  softwareTypeCode: integer("software_type_code"),
  proName: varchar("pro_name").notNull(),
  subsystemId: uuid("subsystem_id"),
  parkCode: varchar("park_code"),
  applyUser: userProfile("apply_user"),
  /**
   * @type { Record<string, unknown> }
   */
  applyPayload: jsonb("apply_payload").notNull(),
  formSummary: text("form_summary"),
  applyStatus: integer("apply_status").notNull().default(0),
  auditStatus: integer("audit_status").notNull().default(0),
  feishuInstanceCode: varchar("feishu_instance_code"),
  feishuStatus: varchar("feishu_status"),
  launchTime: varchar("launch_time"),
  activationCode: varchar("activation_code"),
  remark: text("remark"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  uniqueIndex("dly_uq_license_code").on(table.licenseCode),
  index("dly_idx_license_apply_status").on(table.applyStatus),
  index("dly_idx_license_instance").on(table.feishuInstanceCode),
]);

export const aiserviceCustomerSms = pgTable("aiservice_customer_sms", {
  phoneKey: text("phone_key").primaryKey(),
  digest: text("digest").notNull(),
  sentAt: customTimestamptz("sent_at", { precision: 6 }).notNull(),
  bucketStart: customTimestamptz("bucket_start", { precision: 6 }).notNull(),
  sendCount: integer("send_count").notNull(),
  attempts: integer("attempts").notNull(),
  active: boolean("active").notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
});

export const dlyDirectoryMap = pgTable("dly_directory_map", {
  kind: varchar("kind").primaryKey(),
  recordId: varchar("record_id").primaryKey(),
  id: uuid("id").notNull().unique(),
}, (table) => [
  uniqueIndex("dly_directory_map_id_key").on(table.id),
]);

export const dlyDictItem = pgTable("dly_dict_item", {
  id: uuid("id").primaryKey().defaultRandom(),
  dictType: varchar("dict_type").notNull(),
  code: varchar("code").notNull(),
  label: varchar("label").notNull(),
  sortNo: integer("sort_no").notNull().default(0),
  enabled: boolean("enabled").notNull().default(true),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
});

export const dlySysParam = pgTable("dly_sys_param", {
  id: uuid("id").primaryKey().defaultRandom(),
  paramKey: varchar("param_key").notNull().unique(),
  paramValue: varchar("param_value").notNull(),
  remark: varchar("remark"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  uniqueIndex("dly_sys_param_param_key_key").on(table.paramKey),
]);

export const dlyCustomer = pgTable("dly_customer", {
  id: uuid("id").primaryKey().defaultRandom(),
  customerNo: varchar("customer_no").notNull().unique(),
  name: varchar("name").notNull().unique(),
  nature: varchar("nature"),
  customerType: varchar("customer_type"),
  province: varchar("province"),
  city: varchar("city"),
  district: varchar("district"),
  dealerRoles: varchar("dealer_roles"),
  crmCustomerId: varchar("crm_customer_id"),
  status: varchar("status").notNull().default('active'),
  remark: varchar("remark"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  uniqueIndex("dly_customer_customer_no_key").on(table.customerNo),
  uniqueIndex("dly_customer_name_key").on(table.name),
]);

export const dlyContact = pgTable("dly_contact", {
  id: uuid("id").primaryKey().defaultRandom(),
  contactNo: varchar("contact_no").notNull().unique(),
  name: varchar("name").notNull(),
  phone: varchar("phone").notNull().unique(),
  customerId: uuid("customer_id"),
  role: varchar("role"),
  status: varchar("status").notNull().default('active'),
  projectIds: jsonb("project_ids"),
  isSystemUser: boolean("is_system_user").notNull().default(false),
  systemAccount: varchar("system_account"),
  businessRoles: varchar("business_roles"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  uniqueIndex("dly_contact_contact_no_key").on(table.contactNo),
  uniqueIndex("dly_contact_phone_key").on(table.phone),
]);

export const dlyContract = pgTable("dly_contract", {
  id: uuid("id").primaryKey().defaultRandom(),
  docNo: varchar("doc_no").notNull(),
  docType: varchar("doc_type").notNull(),
  title: varchar("title").notNull(),
  customerId: uuid("customer_id"),
  projectId: uuid("project_id"),
  projectLocation: varchar("project_location"),
  needSiteVisit: boolean("need_site_visit").notNull().default(true),
  debugMode: varchar("debug_mode").notNull().default('onsite'),
  needConstruction: boolean("need_construction").notNull().default(false),
  warrantyStartRule: varchar("warranty_start_rule").notNull().default('after_acceptance'),
  warrantyMonths: integer("warranty_months").notNull().default(12),
  amount: numeric("amount").default('0'),
  status: varchar("status").notNull().default('draft'),
  orderNo: varchar("order_no"),
  crmDocId: varchar("crm_doc_id"),
  remark: varchar("remark"),
  deliverySource: jsonb("delivery_source"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
});

export const dlyDevice = pgTable("dly_device", {
  id: uuid("id").primaryKey().defaultRandom(),
  sn: varchar("sn").notNull().unique(),
  name: varchar("name").notNull(),
  model: varchar("model"),
  projectId: uuid("project_id"),
  contractId: uuid("contract_id"),
  status: varchar("status").notNull().default('in_use'),
  warrantyStart: date("warranty_start"),
  warrantyEnd: date("warranty_end"),
  warrantyState: varchar("warranty_state"),
  maintenanceEnd: date("maintenance_end"),
  lastRepairAt: customTimestamptz("last_repair_at", { precision: 6 }),
  installedAt: date("installed_at"),
  partsBom: varchar("parts_bom"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  uniqueIndex("dly_device_sn_key").on(table.sn),
]);

export const dlyServiceGrid = pgTable("dly_service_grid", {
  id: uuid("id").primaryKey().defaultRandom(),
  gridNo: varchar("grid_no").notNull().unique(),
  province: varchar("province").notNull(),
  city: varchar("city").notNull(),
  district: varchar("district").notNull(),
  name: varchar("name").notNull(),
  staffId: uuid("staff_id"),
  backupStaffId: uuid("backup_staff_id"),
  isHq: boolean("is_hq").notNull().default(false),
  status: varchar("status").notNull().default('active'),
  town: varchar("town").notNull(),
  country: varchar("country"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  uniqueIndex("dly_service_grid_grid_no_key").on(table.gridNo),
]);

export const dlyStaff = pgTable("dly_staff", {
  id: uuid("id").primaryKey().defaultRandom(),
  staffNo: varchar("staff_no").notNull().unique(),
  name: varchar("name").notNull(),
  phone: varchar("phone").notNull(),
  staffType: varchar("staff_type").notNull(),
  providerId: uuid("provider_id"),
  skills: varchar("skills"),
  serviceRegion: varchar("service_region"),
  status: varchar("status").notNull().default('active'),
  department: varchar("department"),
  gridId: uuid("grid_id"),
  productCategories: varchar("product_categories"),
  commonLocation: varchar("common_location"),
  score: numeric("score"),
  busyStatus: varchar("busy_status"),
  platformUserId: varchar("platform_user_id").unique(),
  staffSource: varchar("staff_source", { length: 32 }).notNull().default('internal'),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  uniqueIndex("dly_staff_staff_no_key").on(table.staffNo),
  uniqueIndex("dly_staff_platform_user_id_key").on(table.platformUserId),
]);

export const dlyServiceProvider = pgTable("dly_service_provider", {
  id: uuid("id").primaryKey().defaultRandom(),
  providerNo: varchar("provider_no").notNull().unique(),
  name: varchar("name").notNull(),
  providerType: varchar("provider_type").notNull(),
  admissionStatus: varchar("admission_status").notNull().default('pending'),
  serviceRegion: varchar("service_region"),
  rating: varchar("rating"),
  status: varchar("status").notNull().default('active'),
  qualificationUrl: text("qualification_url"),
  constructionTypes: varchar("construction_types"),
  gridIds: jsonb("grid_ids"),
  engineerCount: integer("engineer_count").notNull().default(0),
  avgScore: numeric("avg_score"),
  settlementAccount: text("settlement_account"),
  invoiceInfo: text("invoice_info"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  uniqueIndex("dly_service_provider_provider_no_key").on(table.providerNo),
]);

export const dlyServiceProject = pgTable("dly_service_project", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectNo: varchar("project_no").notNull().unique(),
  name: varchar("name").notNull(),
  province: varchar("province"),
  city: varchar("city"),
  district: varchar("district"),
  address: varchar("address").notNull(),
  customerId: uuid("customer_id"),
  managerContactId: uuid("manager_contact_id"),
  siteContactId: uuid("site_contact_id"),
  status: varchar("status").notNull().default('lead'),
  needSiteVisit: boolean("need_site_visit").notNull().default(true),
  gridId: uuid("grid_id"),
  gridStaffId: uuid("grid_staff_id"),
  warrantyStartRule: varchar("warranty_start_rule"),
  source: varchar("source"),
  sourceTicketId: uuid("source_ticket_id"),
  remark: varchar("remark"),
  projectTags: varchar("project_tags"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  uniqueIndex("dly_service_project_project_no_key").on(table.projectNo),
]);

export const dlyTicket = pgTable("dly_ticket", {
  id: uuid("id").primaryKey().defaultRandom(),
  ticketNo: varchar("ticket_no").notNull().unique(),
  title: varchar("title").notNull(),
  ticketType: varchar("ticket_type").notNull(),
  source: varchar("source"),
  projectId: uuid("project_id"),
  contractId: uuid("contract_id"),
  surveyTicketId: uuid("survey_ticket_id"),
  deviceIds: jsonb("device_ids"),
  customerId: uuid("customer_id"),
  contactName: varchar("contact_name"),
  contactPhone: varchar("contact_phone"),
  problemTypes: varchar("problem_types"),
  description: text("description"),
  faultPhotos: jsonb("fault_photos"),
  province: varchar("province"),
  city: varchar("city"),
  district: varchar("district"),
  serviceAddress: varchar("service_address"),
  expectAt: customTimestamptz("expect_at", { precision: 6 }),
  appointmentAt: customTimestamptz("appointment_at", { precision: 6 }),
  priority: varchar("priority").notNull().default('P2'),
  status: varchar("status").notNull().default('pending_dispatch'),
  handlerStaffId: uuid("handler_staff_id"),
  providerId: uuid("provider_id"),
  dispatchMode: varchar("dispatch_mode"),
  gridId: uuid("grid_id"),
  needConstruction: boolean("need_construction"),
  currentNode: varchar("current_node"),
  firstResponseAt: customTimestamptz("first_response_at", { precision: 6 }),
  firstResponseOvertime: boolean("first_response_overtime"),
  respondNote: text("respond_note"),
  checkinAt: customTimestamptz("checkin_at", { precision: 6 }),
  checkoutAt: customTimestamptz("checkout_at", { precision: 6 }),
  actualStart: customTimestamptz("actual_start", { precision: 6 }),
  actualEnd: customTimestamptz("actual_end", { precision: 6 }),
  workMinutes: integer("work_minutes"),
  isDirect: boolean("is_direct"),
  faultReason: varchar("fault_reason"),
  solution: text("solution"),
  inWarranty: varchar("in_warranty"),
  chargeAmount: numeric("charge_amount"),
  reportUrl: text("report_url"),
  customerSignUrl: text("customer_sign_url"),
  rating: integer("rating"),
  closedAt: customTimestamptz("closed_at", { precision: 6 }),
  surveyConclusion: varchar("survey_conclusion"),
  surveyReport: text("survey_report"),
  quoteAmount: numeric("quote_amount"),
  difficulty: varchar("difficulty"),
  riskNote: text("risk_note"),
  acceptMode: varchar("accept_mode"),
  acceptAt: customTimestamptz("accept_at", { precision: 6 }),
  assistantStaffIds: jsonb("assistant_staff_ids"),
  contactId: uuid("contact_id"),
  effectiveMinutes: integer("effective_minutes"),
  deliveryFields: jsonb("delivery_fields"),
  deliveryRevision: integer("delivery_revision").default(0),
  constructionExecution: jsonb("construction_execution"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  uniqueIndex("dly_ticket_ticket_no_key").on(table.ticketNo),
  index("dly_ticket_type_status_idx").on(table.ticketType, table.status),
  index("dly_ticket_project_idx").on(table.projectId),
  index("dly_ticket_handler_idx").on(table.handlerStaffId),
]);

export const dlyTicketExecRecord = pgTable("dly_ticket_exec_record", {
  id: uuid("id").primaryKey().defaultRandom(),
  ticketId: uuid("ticket_id").notNull(),
  staffId: uuid("staff_id"),
  recordType: varchar("record_type").notNull(),
  location: varchar("location"),
  photos: jsonb("photos"),
  checkoutType: varchar("checkout_type"),
  actionName: varchar("action_name"),
  actionResult: varchar("action_result"),
  note: text("note"),
  workMinutes: integer("work_minutes"),
  happenedAt: customTimestamptz("happened_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  recordNo: varchar("record_no"),
  distanceMeters: integer("distance_meters"),
  locationAbnormal: varchar("location_abnormal"),
  procedureName: varchar("procedure_name"),
  checkItemName: varchar("check_item_name"),
  checkItemResult: varchar("check_item_result"),
  deliveryNode: varchar("delivery_node"),
  executionPayload: jsonb("execution_payload"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  index("dly_exec_ticket_idx").on(table.ticketId),
]);

export const dlyTicketDispatch = pgTable("dly_ticket_dispatch", {
  id: uuid("id").primaryKey().defaultRandom(),
  ticketId: uuid("ticket_id").notNull(),
  opType: varchar("op_type").notNull(),
  operatorName: varchar("operator_name"),
  fromStaffId: uuid("from_staff_id"),
  toStaffId: uuid("to_staff_id"),
  reason: varchar("reason"),
  reasonNote: varchar("reason_note"),
  scopeLevel: varchar("scope_level"),
  dispatchNo: varchar("dispatch_no"),
  operatorStaffId: uuid("operator_staff_id"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
});

export const dlyTicketLog = pgTable("dly_ticket_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  ticketId: uuid("ticket_id").notNull(),
  action: varchar("action").notNull(),
  content: text("content"),
  operator: userProfile("operator"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
}, (table) => [
  index("dly_log_ticket_idx").on(table.ticketId),
]);

export const dlyServiceSubsystem = pgTable("dly_service_subsystem", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name").notNull(),
  projectId: uuid("project_id").notNull(),
  contractId: uuid("contract_id").notNull(),
  productType: varchar("product_type").notNull(),
  systemSoftware: varchar("system_software").notNull(),
  parkcode: varchar("parkcode"),
  authorizationTime: varchar("authorization_time"),
  carparkCount: integer("carpark_count"),
  channelCount: integer("channel_count"),
  countsSourceTicketId: uuid("counts_source_ticket_id"),
  parkingSpaceCount: integer("parking_space_count"),
  longitude: numeric("longitude"),
  latitude: numeric("latitude"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by"),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 6 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by"),
});

// table aliases
export const aiserviceCustomerSmsTable = aiserviceCustomerSms;
export const dlyContactTable = dlyContact;
export const dlyContractTable = dlyContract;
export const dlyCustomerTable = dlyCustomer;
export const dlyDeliveryRoleTable = dlyDeliveryRole;
export const dlyDeliveryRoleMemberTable = dlyDeliveryRoleMember;
export const dlyDeliveryRolePermissionTable = dlyDeliveryRolePermission;
export const dlyDeviceTable = dlyDevice;
export const dlyDictItemTable = dlyDictItem;
export const dlyDirectoryMapTable = dlyDirectoryMap;
export const dlyLicenseApplyTable = dlyLicenseApply;
export const dlyLicenseApproverTable = dlyLicenseApprover;
export const dlyLicenseFlowLogTable = dlyLicenseFlowLog;
export const dlyPermissionAuditLogTable = dlyPermissionAuditLog;
export const dlyServiceGridTable = dlyServiceGrid;
export const dlyServiceProjectTable = dlyServiceProject;
export const dlyServiceProviderTable = dlyServiceProvider;
export const dlyServiceSubsystemTable = dlyServiceSubsystem;
export const dlyStaffTable = dlyStaff;
export const dlySysParamTable = dlySysParam;
export const dlyTicketTable = dlyTicket;
export const dlyTicketDispatchTable = dlyTicketDispatch;
export const dlyTicketExecRecordTable = dlyTicketExecRecord;
export const dlyTicketLogTable = dlyTicketLog;
export const responsibilitySyncStateTable = responsibilitySyncState;
export const serviceReadCacheTable = serviceReadCache;
export const serviceWorkRuntimeTable = serviceWorkRuntime;
