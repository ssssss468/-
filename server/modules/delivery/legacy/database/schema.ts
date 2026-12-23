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

export const serviceSubsystem = pgTable("dly_service_subsystem", {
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
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  index("dly_idx_service_subsystem_project").on(table.projectId),
  index("dly_idx_service_subsystem_contract").on(table.contractId),
]);

export const ticketLog = pgTable("dly_ticket_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  ticketId: uuid("ticket_id").notNull(),
  action: varchar("action").notNull(),
  content: text("content"),
  operator: userProfile("operator"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  index("dly_idx_ticket_log_ticket").on(table.ticketId),
]);

export const ticketDispatch = pgTable("dly_ticket_dispatch", {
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
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  index("dly_idx_dispatch_ticket").on(table.ticketId),
]);

export const ticketExecRecord = pgTable("dly_ticket_exec_record", {
  id: uuid("id").primaryKey().defaultRandom(),
  ticketId: uuid("ticket_id").notNull(),
  staffId: uuid("staff_id"),
  recordType: varchar("record_type").notNull(),
  location: varchar("location"),
  /**
   * @type { string[] }
   */
  photos: jsonb("photos"),
  checkoutType: varchar("checkout_type"),
  actionName: varchar("action_name"),
  actionResult: varchar("action_result"),
  note: text("note"),
  workMinutes: integer("work_minutes"),
  happenedAt: customTimestamptz("happened_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  recordNo: varchar("record_no"),
  distanceMeters: integer("distance_meters"),
  locationAbnormal: varchar("location_abnormal"),
  procedureName: varchar("procedure_name"),
  checkItemName: varchar("check_item_name"),
  checkItemResult: varchar("check_item_result"),
  deliveryNode: varchar("delivery_node"),
  /**
   * @type { Record<string, unknown> }
   */
  executionPayload: jsonb("execution_payload"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  index("dly_idx_exec_ticket").on(table.ticketId),
]);

export const ticket = pgTable("dly_ticket", {
  id: uuid("id").primaryKey().defaultRandom(),
  ticketNo: varchar("ticket_no").notNull().unique(),
  title: varchar("title").notNull(),
  ticketType: varchar("ticket_type").notNull(),
  source: varchar("source"),
  projectId: uuid("project_id"),
  contractId: uuid("contract_id"),
  surveyTicketId: uuid("survey_ticket_id"),
  /**
   * @type { string[] }
   */
  deviceIds: jsonb("device_ids"),
  customerId: uuid("customer_id"),
  contactName: varchar("contact_name"),
  contactPhone: varchar("contact_phone"),
  problemTypes: varchar("problem_types"),
  description: text("description"),
  /**
   * @type { string[] }
   */
  faultPhotos: jsonb("fault_photos"),
  province: varchar("province"),
  city: varchar("city"),
  district: varchar("district"),
  serviceAddress: varchar("service_address"),
  expectAt: customTimestamptz("expect_at"),
  appointmentAt: customTimestamptz("appointment_at"),
  priority: varchar("priority").notNull().default('P2'),
  status: varchar("status").notNull().default('pending_dispatch'),
  handlerStaffId: uuid("handler_staff_id"),
  providerId: uuid("provider_id"),
  dispatchMode: varchar("dispatch_mode"),
  gridId: uuid("grid_id"),
  needConstruction: boolean("need_construction"),
  currentNode: varchar("current_node"),
  firstResponseAt: customTimestamptz("first_response_at"),
  firstResponseOvertime: boolean("first_response_overtime"),
  respondNote: text("respond_note"),
  checkinAt: customTimestamptz("checkin_at"),
  checkoutAt: customTimestamptz("checkout_at"),
  actualStart: customTimestamptz("actual_start"),
  actualEnd: customTimestamptz("actual_end"),
  workMinutes: integer("work_minutes"),
  isDirect: boolean("is_direct"),
  faultReason: varchar("fault_reason"),
  solution: text("solution"),
  inWarranty: varchar("in_warranty"),
  chargeAmount: numeric("charge_amount"),
  reportUrl: text("report_url"),
  customerSignUrl: text("customer_sign_url"),
  rating: integer("rating"),
  closedAt: customTimestamptz("closed_at"),
  surveyConclusion: varchar("survey_conclusion"),
  surveyReport: text("survey_report"),
  quoteAmount: numeric("quote_amount"),
  difficulty: varchar("difficulty"),
  riskNote: text("risk_note"),
  acceptMode: varchar("accept_mode"),
  acceptAt: customTimestamptz("accept_at"),
  assistantStaffIds: jsonb("assistant_staff_ids"),
  contactId: uuid("contact_id"),
  effectiveMinutes: integer("effective_minutes"),
  /**
   * @type { Record<string, unknown> }
   */
  deliveryFields: jsonb("delivery_fields"),
  deliveryRevision: integer("delivery_revision").default(0),
  constructionExecution: jsonb("construction_execution"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  uniqueIndex("dly_uq_ticket_no").on(table.ticketNo),
  index("dly_idx_ticket_type_status").on(table.ticketType, table.status),
  index("dly_idx_ticket_project").on(table.projectId),
  index("dly_idx_ticket_handler").on(table.handlerStaffId),
  // Complex index: CREATE UNIQUE INDEX idx_delivery_project_order_material ON ticket USING btree (project_id, ((delivery_fields ->> 'orderNo'::text)), ((delivery_fields ->> 'serviceMaterialCode'::text))) WHERE (((ticket_type)::text = 'delivery'::text) AND (COALESCE((delivery_fields ->> 'orderNo'::text), ''::text) <> ''::text) AND (COALESCE((delivery_fields ->> 'serviceMaterialCode'::text), ''::text) <> ''::text)),
]);

export const serviceProject = pgTable("dly_service_project", {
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
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  uniqueIndex("dly_uq_service_project_no").on(table.projectNo),
  uniqueIndex("dly_uq_service_project_name").on(table.name),
]);

export const serviceProvider = pgTable("dly_service_provider", {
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
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  uniqueIndex("dly_uq_provider_no").on(table.providerNo),
]);

export const staff = pgTable("dly_staff", {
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
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  uniqueIndex("dly_uq_staff_no").on(table.staffNo),
  uniqueIndex("dly_uq_staff_platform_user").on(table.platformUserId),
]);

export const serviceGrid = pgTable("dly_service_grid", {
  id: uuid("id").primaryKey().defaultRandom(),
  gridNo: varchar("grid_no").notNull().unique(),
  province: varchar("province").notNull(),
  city: varchar("city").notNull(),
  district: varchar("district").notNull(),
  town: varchar("town").notNull().default(''),
  name: varchar("name").notNull(),
  staffId: uuid("staff_id"),
  backupStaffId: uuid("backup_staff_id"),
  isHq: boolean("is_hq").notNull().default(false),
  status: varchar("status").notNull().default('active'),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  uniqueIndex("dly_uq_grid_no").on(table.gridNo),
]);

export const device = pgTable("dly_device", {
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
  lastRepairAt: customTimestamptz("last_repair_at"),
  installedAt: date("installed_at"),
  partsBom: varchar("parts_bom"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  uniqueIndex("dly_uq_device_sn").on(table.sn),
  index("dly_idx_device_project").on(table.projectId),
]);

export const contract = pgTable("dly_contract", {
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
  /**
   * @type { Record<string, unknown> }
   */
  deliverySource: jsonb("delivery_source"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  uniqueIndex("dly_uq_contract_no").on(table.docNo),
  index("dly_idx_contract_customer").on(table.customerId),
  index("dly_idx_contract_project").on(table.projectId),
]);

export const contact = pgTable("dly_contact", {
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
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  uniqueIndex("dly_uq_contact_no").on(table.contactNo),
  uniqueIndex("dly_uq_contact_phone").on(table.phone),
  index("dly_idx_contact_customer").on(table.customerId),
]);

export const customer = pgTable("dly_customer", {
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
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  uniqueIndex("dly_uq_customer_no").on(table.customerNo),
  uniqueIndex("dly_uq_customer_name").on(table.name),
]);

export const sysParam = pgTable("dly_sys_param", {
  id: uuid("id").primaryKey().defaultRandom(),
  paramKey: varchar("param_key").notNull().unique(),
  paramValue: varchar("param_value").notNull(),
  remark: varchar("remark"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  uniqueIndex("dly_uq_sys_param_key").on(table.paramKey),
]);

export const dictItem = pgTable("dly_dict_item", {
  id: uuid("id").primaryKey().defaultRandom(),
  dictType: varchar("dict_type").notNull(),
  code: varchar("code").notNull(),
  label: varchar("label").notNull(),
  sortNo: integer("sort_no").notNull().default(0),
  enabled: boolean("enabled").notNull().default(true),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  uniqueIndex("dly_uq_dict_item_type_code").on(table.dictType, table.code),
]);

export const kingdeeOpLog = pgTable("dly_kingdee_op_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  batchId: uuid("batch_id"),
  allocationId: uuid("allocation_id"),
  action: varchar("action").notNull(),
  target: varchar("target"),
  /**
   * @type { [key: string]: unknown }
   */
  requestSummary: jsonb("request_summary"),
  responseSummary: text("response_summary"),
  success: boolean("success").notNull().default(false),
  errorMessage: text("error_message"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  index("dly_idx_kingdee_op_log_batch").on(table.batchId),
]);

export const kingdeeConfig = pgTable("dly_kingdee_config", {
  id: uuid("id").primaryKey().defaultRandom(),
  baseUrl: text("base_url").notNull(),
  acctId: varchar("acct_id").notNull(),
  username: varchar("username").notNull(),
  password: varchar("password").notNull(),
  connected: boolean("connected").notNull().default(false),
  lastCheckedAt: customTimestamptz("last_checked_at"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
});

export const contractMapping = pgTable("dly_contract_mapping", {
  id: uuid("id").primaryKey().defaultRandom(),
  sourceContractNo: varchar("source_contract_no").notNull().unique(),
  erpContractNo: varchar("erp_contract_no").notNull(),
  source: varchar("source").notNull().default('manual'),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  uniqueIndex("dly_uq_contract_mapping_source").on(table.sourceContractNo),
]);

export const paymentAllocation = pgTable("dly_payment_allocation", {
  id: uuid("id").primaryKey().defaultRandom(),
  batchId: uuid("batch_id").notNull(),
  rowId: uuid("row_id").notNull(),
  erpContractNo: varchar("erp_contract_no").notNull(),
  planId: varchar("plan_id"),
  planNo: varchar("plan_no"),
  planDueDate: date("plan_due_date"),
  planAmount: numeric("plan_amount").notNull().default('0'),
  linkedReceivedAmount: numeric("linked_received_amount").notNull().default('0'),
  allocatedAmount: numeric("allocated_amount").notNull().default('0'),
  afterAmount: numeric("after_amount").notNull().default('0'),
  status: varchar("status").notNull().default('pending'),
  receiptBillNo: varchar("receipt_bill_no"),
  errorType: varchar("error_type"),
  errorMessage: text("error_message"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  index("dly_idx_payment_allocation_batch").on(table.batchId),
  index("dly_idx_payment_allocation_row").on(table.rowId),
]);

export const paymentBatchRow = pgTable("dly_payment_batch_row", {
  id: uuid("id").primaryKey().defaultRandom(),
  batchId: uuid("batch_id").notNull(),
  rowNo: integer("row_no").notNull(),
  contractNo: varchar("contract_no").notNull(),
  customerName: varchar("customer_name"),
  settledAmount: numeric("settled_amount").notNull().default('0'),
  /**
   * @type { [key: string]: string }
   */
  rawData: jsonb("raw_data"),
  matchStatus: varchar("match_status").notNull().default('pending'),
  erpContractNo: varchar("erp_contract_no"),
  matchEvidence: text("match_evidence"),
  errorType: varchar("error_type"),
  errorMessage: text("error_message"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  index("dly_idx_payment_batch_row_batch").on(table.batchId),
]);

export const paymentBatch = pgTable("dly_payment_batch", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: varchar("title").notNull(),
  status: varchar("status").notNull().default('draft'),
  payDate: date("pay_date"),
  bankAccount: varchar("bank_account"),
  summaryText: varchar("summary_text"),
  sourceFileName: varchar("source_file_name"),
  sourceFileUrl: text("source_file_url"),
  totalAmount: numeric("total_amount").notNull().default('0'),
  confirmedAt: customTimestamptz("confirmed_at"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  index("dly_idx_payment_batch_status").on(table.status),
]);

export const licenseApply = pgTable("dly_license_apply", {
  id: uuid("id").primaryKey().defaultRandom(),
  licenseCode: varchar("license_code").notNull(),
  applyTypeCode: integer("apply_type_code").notNull(),
  softwareTypeCode: integer("software_type_code"),
  proName: varchar("pro_name").notNull(),
  subsystemId: uuid("subsystem_id"),
  parkCode: varchar("park_code"),
  applyUser: userProfile("apply_user"),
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
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  uniqueIndex("dly_uq_license_code").on(table.licenseCode),
  index("dly_idx_license_apply_status").on(table.applyStatus),
  index("dly_idx_license_instance").on(table.feishuInstanceCode),
]);

export const licenseFlowLog = pgTable("dly_license_flow_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  applyId: uuid("apply_id").notNull(),
  action: varchar("action").notNull(),
  nodeName: varchar("node_name"),
  operatorName: varchar("operator_name"),
  opinion: text("opinion"),
  feishuTaskId: varchar("feishu_task_id"),
  occurredAt: customTimestamptz("occurred_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  index("dly_idx_license_flow_log_apply").on(table.applyId),
]);

export const licenseApprover = pgTable("dly_license_approver", {
  id: uuid("id").primaryKey().defaultRandom(),
  level: integer("level").notNull(),
  approverUserId: varchar("approver_user_id").notNull(),
  approverName: varchar("approver_name").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`NULL`),
}, (table) => [
  index("dly_idx_license_approver_level").on(table.level),
]);

// table aliases
export const contactTable = contact;
export const contractTable = contract;
export const contractMappingTable = contractMapping;
export const customerTable = customer;
export const deviceTable = device;
export const dictItemTable = dictItem;
export const kingdeeConfigTable = kingdeeConfig;
export const kingdeeOpLogTable = kingdeeOpLog;
export const paymentAllocationTable = paymentAllocation;
export const paymentBatchTable = paymentBatch;
export const paymentBatchRowTable = paymentBatchRow;
export const serviceGridTable = serviceGrid;
export const serviceProjectTable = serviceProject;
export const serviceProviderTable = serviceProvider;
export const serviceSubsystemTable = serviceSubsystem;
export const staffTable = staff;
export const sysParamTable = sysParam;
export const ticketTable = ticket;
export const ticketDispatchTable = ticketDispatch;
export const ticketExecRecordTable = ticketExecRecord;
export const ticketLogTable = ticketLog;
export const licenseApplyTable = licenseApply;
export const licenseFlowLogTable = licenseFlowLog;
export const licenseApproverTable = licenseApprover;
