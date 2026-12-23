import {baseContractDebugMode} from '@shared/delivery-source/debug-mode';
import {Inject, Injectable, ServiceUnavailableException} from '@nestjs/common';
import {DRIZZLE_DATABASE, type PostgresJsDatabase} from '@lark-apaas/fullstack-nestjs-core';
import {eq, sql, and, like, notInArray, count, inArray} from 'drizzle-orm';
import {createHash} from 'node:crypto';
import {DeliveryBaseReader} from './base-reader.service';
import {ids, text, type BaseRow} from '../service-center/base-value';
import {staff, serviceProject, serviceGrid, serviceProvider, contract} from './legacy/database/schema';
import { normalizeEmployeePhone } from '../employee-auth/employee-session';

type DirectoryKey = 'projects'|'staff'|'grids'|'providers'|'contracts'|'providerArchive'|'providerContacts';
type ExternalProvider = {key:string; id:string; name:string};
type ExternalContact = {
  recordId:string;
  name:string;
  phone:string;
  userId:string;
  provider:ExternalProvider|null;
  roleEnabled:boolean;
};
type StaffRow = typeof staff.$inferSelect;

const uuid = (kind: string, id: string) => {const h=createHash('sha256').update('delivery:'+kind+':'+id).digest('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32)};
const excluded = (column: string) => sql`excluded.${sql.identifier(column)}`;
const chunks = <T>(items: T[]) => Array.from({length: Math.ceil(items.length / 1000)}, (_, i) => items.slice(i * 1000, (i + 1) * 1000));
const EXTERNAL_DIRECTORY_TTL = 10000;
const IDENTITY_SYNC_TTL = 10000;

@Injectable()
export class DeliveryDirectoryService {
  private at=0;
  private pending: Promise<unknown>|null=null;
  private readonly identityAt=new Map<string,number>();
  private readonly identityPending=new Map<string,Promise<void>>();
  private externalContactsCache: {expiresAt:number; contacts:ExternalContact[]}|null=null;
  private externalContactsPending: Promise<ExternalContact[]>|null=null;
  private failure: string|null=null;
  private counts: Record<string, number>={};
  constructor(private readonly base: DeliveryBaseReader, @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  private async externalDirectoryRows(key: DirectoryKey, fields: string[]) {
    const rows: BaseRow[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.base.search(key, fields, undefined, cursor, 500);
      rows.push(...(page.items ?? []));
      const next = page.has_more ? page.page_token : undefined;
      if (next && next === cursor) throw new ServiceUnavailableException('施工管理系统人员分页异常');
      cursor = next;
    } while (cursor);
    return rows;
  }

  private async externalDirectory(): Promise<ExternalContact[]> {
    if (this.externalContactsCache && this.externalContactsCache.expiresAt > Date.now())
      return this.externalContactsCache.contacts;
    if (this.externalContactsPending) return this.externalContactsPending;
    const pending = (async () => {
      const [providerRows, contactRows] = await Promise.all([
        this.externalDirectoryRows('providerArchive', ['服务商名称', '服务商ID', '准入状态']),
        this.externalDirectoryRows('providerContacts', ['姓名', '服务商ID', '角色状态', '飞书用户ID', '手机号']),
      ]);
      const providers = new Map<string, ExternalProvider>();
      for (const row of providerRows) {
        const key = text(row.fields['服务商ID']).trim() || row.record_id || '';
        const name = text(row.fields['服务商名称']).trim();
        if (!key || !name || text(row.fields['准入状态']).trim() !== '通过') continue;
        providers.set(key, { key, id: uuid('providers', key), name });
      }
      const contacts: ExternalContact[] = [];
      for (const row of contactRows) {
        const recordId = row.record_id || '';
        if (!recordId) continue;
        const providerKey = text(row.fields['服务商ID']).trim();
        contacts.push({
          recordId,
          name: text(row.fields['姓名']).trim(),
          phone: text(row.fields['手机号']).trim(),
          userId: text(row.fields['飞书用户ID']).trim(),
          provider: providers.get(providerKey) ?? null,
          roleEnabled: text(row.fields['角色状态']).trim() === '启用',
        });
      }
      this.externalContactsCache = { expiresAt: Date.now() + EXTERNAL_DIRECTORY_TTL, contacts };
      return contacts;
    })().finally(() => { this.externalContactsPending = null; });
    this.externalContactsPending = pending;
    return pending;
  }

  private async ensureExternalProvider(provider: ExternalProvider) {
    await this.db.insert(serviceProvider).values({
      id: provider.id, providerNo: 'BASE-' + provider.key,
      name: provider.name, providerType: 'external',
    }).onConflictDoUpdate({
      target: serviceProvider.id,
      set: { name: provider.name, updatedAt: new Date() },
    });
  }

  private async saveExternalContact(contact: ExternalContact, existingId?: string, userId?: string | null) {
    if (!contact.provider) throw new ServiceUnavailableException('施工管理系统联系人所属服务商未准入');
    await this.ensureExternalProvider(contact.provider);
    const targetId = existingId ?? uuid('staff', contact.recordId);
    let [existing] = await this.db.select().from(staff).where(eq(staff.id, targetId)).limit(1);
    if (!existing && !existingId) {
      const [byNo] = await this.db.select().from(staff)
        .where(eq(staff.staffNo, 'BASE-' + contact.recordId)).limit(1);
      existing = byNo;
    }
    const phone = contact.phone || existing?.phone || '-';
    const values = {
      name: contact.name,
      phone,
      staffType: 'provider_engineer',
      providerId: contact.provider.id,
      status: 'active',
      platformUserId: userId ?? null,
      staffSource: 'construction_management',
      updatedAt: new Date(),
    };
    if (existing) {
      await this.db.update(staff).set(values).where(eq(staff.id, existing.id));
      return existing.id;
    }
    await this.db.insert(staff).values({
      id: targetId,
      staffNo: 'BASE-' + contact.recordId,
      ...values,
    });
    return targetId;
  }

  private async boundStaff(userId: string): Promise<StaffRow | undefined> {
    const [row] = await this.db.select().from(staff).where(eq(staff.platformUserId, userId)).limit(1);
    return row;
  }

  private async syncExternalIdentity(userId: string, bound?: StaffRow) {
    const current = bound ?? await this.boundStaff(userId);
    if (current?.staffSource === 'internal') return;
    const contacts = await this.externalDirectory();
    const active = contacts.filter(contact =>
      contact.userId === userId && contact.provider && contact.roleEnabled && contact.name);
    if (!active.length) {
      if (current?.staffSource === 'construction_management' && current.status !== 'disabled') {
        await this.db.update(staff).set({ status: 'disabled', updatedAt: new Date() })
          .where(eq(staff.id, current.id));
      }
      return;
    }
    const existingId = current?.staffSource === 'construction_management' ? current.id : undefined;
    await this.saveExternalContact(active[0], existingId, userId);
  }

  async loginStaff(phone: string) {
    const candidates = await this.db.select().from(staff).where(sql`
      regexp_replace(${staff.phone}, '[[:space:]()+-]', '', 'g') IN (${phone}, ${'86' + phone}, ${'0086' + phone})
    `).limit(50);
    const normalized = candidates.filter(person => normalizeEmployeePhone(person.phone) === phone);
    const internal = normalized.filter(person => person.staffSource === 'internal');
    if (internal.length) {
      const active = internal.filter(person => person.status === 'active');
      return active.length === 1 ? active[0] : null;
    }
    const contacts = await this.externalDirectory();
    const contact = contacts.find(item =>
      item.provider && item.roleEnabled && item.name &&
      item.phone && normalizeEmployeePhone(item.phone) === phone);
    if (!contact) {
      const stale = normalized.filter(person =>
        person.staffSource === 'construction_management' && person.status === 'active');
      if (stale.length) {
        await this.db.update(staff).set({ status: 'disabled', updatedAt: new Date() })
          .where(inArray(staff.id, stale.map(person => person.id)));
      }
      return null;
    }
    if (contact.userId) {
      const bound = await this.boundStaff(contact.userId);
      if (bound?.staffSource === 'internal')
        return bound.status === 'active' && normalizeEmployeePhone(bound.phone) === phone ? bound : null;
      if (bound) {
        const id = await this.saveExternalContact(contact, bound.id, contact.userId);
        const [saved] = await this.db.select().from(staff).where(eq(staff.id, id)).limit(1);
        return saved?.status === 'active' ? saved : null;
      }
    }
    const id = await this.saveExternalContact(contact, undefined, contact.userId || null);
    const [saved] = await this.db.select().from(staff).where(eq(staff.id, id)).limit(1);
    return saved?.status === 'active' ? saved : null;
  }

  private async all(key:'projects'|'staff'|'grids'|'providers'|'contracts', _name:string) {
    const rows:BaseRow[]=[];let cursor:string|undefined;
    do {const page=await this.base.search(key,[],undefined,cursor,500);rows.push(...(page.items??[]));const next=page.has_more?page.page_token:undefined;if(next&&next===cursor)throw new ServiceUnavailableException('基础资料分页异常');cursor=next;}while(cursor);
    return rows;
  }
  private person(row: BaseRow): typeof staff.$inferInsert {
    const f=row.fields, provider=ids(f['所属服务商'])[0], active=text(f['状态'])==='在岗', user=text(f['妙搭用户ID']);
    return {id:uuid('staff',row.record_id!),staffNo:'BASE-'+row.record_id,name:text(f['姓名']),phone:text(f['对外服务电话'])||text(f['电话']),staffType:text(f['人员类型'])==='外部'?'provider_engineer':text(f['人员类型'])==='内部'?'internal_engineer':'unknown',providerId:provider?uuid('providers',provider):null,status:active?'active':'disabled',platformUserId:active&&user?user:null,department:text(f['所属部门']),staffSource:'internal'};
  }
  async syncStaffRecords(rows: BaseRow[], database: PostgresJsDatabase = this.db) {
    for (const part of chunks(rows.map(r=>this.person(r)))) await database.insert(staff).values(part).onConflictDoUpdate({target:staff.id,set:{name:excluded('name'),phone:excluded('phone'),staffType:excluded('staff_type'),status:excluded('status'),platformUserId:excluded('platform_user_id'),providerId:excluded('provider_id'),department:excluded('department'),staffSource:excluded('staff_source'),updatedAt:new Date()}});
  }
  private people(rows: BaseRow[]) { return this.syncStaffRecords(rows); }
  private gridAt=0;
  private gridPending:Promise<void>|null=null;
  private syncGridReferences(){
    if(this.gridPending)return this.gridPending;
    this.gridPending=(async()=>{
      const people=await this.all('staff','姓名'),grids=await this.all('grids','网格名称');
      if(!grids.length)throw new ServiceUnavailableException('系统服务网格为空，请先维护网格员');
      await this.people(people);
      const known=new Set(people.map(r=>r.record_id));
      for(const part of chunks(grids.map(r=>{const f=r.fields,owners=ids(f['网格负责人']);return {id:uuid('grids',r.record_id!),gridNo:'BASE-'+r.record_id,name:text(f['网格名称']),province:text(f['省']),city:text(f['市']),district:text(f['区／县']),town:text(f['所属镇街']),staffId:owners.length===1&&known.has(owners[0])?uuid('staff',owners[0]):null,status:text(f['状态'])==='有效'?'active':'disabled'}})))await this.db.insert(serviceGrid).values(part).onConflictDoUpdate({target:serviceGrid.id,set:{name:excluded('name'),province:excluded('province'),city:excluded('city'),district:excluded('district'),town:excluded('town'),staffId:excluded('staff_id'),status:excluded('status'),updatedAt:new Date()}});
      await this.db.update(serviceGrid).set({status:'disabled'}).where(and(like(serviceGrid.gridNo,'BASE-%'),notInArray(serviceGrid.id,grids.map(r=>uuid('grids',r.record_id!)))));
      this.gridAt=Date.now();
    })().finally(()=>{this.gridPending=null});
    return this.gridPending;
  }
  private async hasGridReferences(){
    if(this.gridAt)return true;
    const rows=await this.db.select({id:serviceGrid.id}).from(serviceGrid).limit(1);
    if(rows.length){this.gridAt=Date.now()-15000;return true;}
    return false;
  }
  async refreshGridReferences(){
    if(this.gridPending){
      if(this.gridAt)return;
      return this.gridPending;
    }
    if(await this.hasGridReferences()){
      if(Date.now()-this.gridAt>=15000)void this.syncGridReferences().catch(()=>{});
      return;
    }
    return this.syncGridReferences();
  }
  async syncIdentity(userId:string) {
    const syncedAt=this.identityAt.get(userId);
    if(syncedAt&&Date.now()-syncedAt<IDENTITY_SYNC_TTL)return;
    const pending=this.identityPending.get(userId);
    if(pending)return pending;
    const promise=this.syncIdentityUncached(userId).then(()=>{
      if(this.identityAt.size>=200)this.identityAt.clear();
      this.identityAt.set(userId,Date.now());
    }).finally(()=>this.identityPending.delete(userId));
    this.identityPending.set(userId,promise);
    return promise;
  }
  private async syncIdentityUncached(userId:string) {
    const bound = await this.boundStaff(userId);
    if (bound?.staffSource === 'internal') return;
    const page=await this.base.search('staff',['姓名'],{conjunction:'and',conditions:[{field_name:'妙搭用户ID',operator:'is',value:[userId]}]},undefined,2);
    if(page.has_more||(page.items?.length??0)>1)throw new ServiceUnavailableException('登录账号对应多个服务人员，请核查基础资料');
    if(page.items?.length){
      const rows=await this.base.batchGet('staff',[page.items[0].record_id!]);
      if(rows[0]){
        if(bound){
          await this.db.update(staff).set({platformUserId:null,status:'disabled',updatedAt:new Date()}).where(eq(staff.id,bound.id));
        }
        await this.people(rows);
        return;
      }
    }
    await this.syncExternalIdentity(userId, bound);
  }
  async ensure() {
    if(this.pending)return this.pending;
    if(Date.now()-this.at<1800000)return {cached:true};
    this.pending=this.sync().finally(()=>{this.pending=null});return this.pending;
  }
  start(retry=false) {
    if (retry) {this.failure=null;this.at=0;}
    if (!this.pending && !this.failure && Date.now()-this.at>=1800000) {
      this.pending=this.sync().catch((error:unknown)=>{
        this.failure=error instanceof ServiceUnavailableException ? error.message : '交付基础资料更新失败，请重试或联系管理员';
      }).finally(()=>{this.pending=null});
    }
    return {state:this.pending?'syncing':this.failure?'error':this.at?'ready':'idle',message:this.failure,counts:this.counts,updatedAt:this.at||null};
  }
  private async sync() {
    const counts:Record<string,number>={};
    const [staffCount]=await this.db.select({total:count()}).from(staff);
    counts.staff=Number(staffCount?.total ?? 0);
    const providers=await this.all('providers','服务商名称');
    const admissionStatuses = new Map([
      ['待准入', 'pending'], ['已准入', 'approved'], ['暂停合作', 'suspended'],
    ]);
    for (const part of chunks(providers.map(row => {
      const admissionStatus = admissionStatuses.get(text(row.fields['准入状态'])) ?? 'pending';
      return {
        id: uuid('providers', row.record_id!), providerNo: 'BASE-' + row.record_id,
        name: text(row.fields['服务商名称']), providerType: 'construction',
        status: admissionStatus === 'approved' ? 'active' : 'disabled', admissionStatus,
      };
    }))) await this.db.insert(serviceProvider).values(part).onConflictDoUpdate({
      target: serviceProvider.id,
      set: { name: excluded('name'), status: excluded('status'), admissionStatus: excluded('admission_status'), updatedAt: new Date() },
    });
    counts.providers=providers.length;
    const grids=await this.all('grids','网格名称');
    counts.grids=grids.length;
    const projects=await this.all('projects','项目名称');
    for(const part of chunks(projects.map(r=>{const f=r.fields,g=ids(f['所属服务网格'])[0],owners=ids(grids.find(r=>r.record_id===g)?.fields['网格负责人']);return {id:uuid('projects',r.record_id!),projectNo:'BASE-'+r.record_id,name:text(f['项目名称']),address:text(f['详细地址']),province:text(f['省']),city:text(f['市']),district:text(f['区／县']),gridId:g?uuid('grids',g):null,gridStaffId:owners.length===1?uuid('staff',owners[0]):null,status:'active',source:'target_base:'+r.record_id}})))await this.db.insert(serviceProject).values(part).onConflictDoUpdate({target:serviceProject.id,set:{name:excluded('name'),address:excluded('address'),province:excluded('province'),city:excluded('city'),district:excluded('district'),gridId:excluded('grid_id'),gridStaffId:excluded('grid_staff_id'),source:excluded('source'),updatedAt:new Date()}});
    counts.projects=projects.length;
    const contracts=await this.all('contracts','合同号');
    for(const part of chunks(contracts.filter(r=>text(r.fields['合同号'])).map(r=>{const f=r.fields,no=text(f['合同号']),project=ids(f['关联项目'])[0],debugMode=baseContractDebugMode(text(f['调试要求']));return {id:uuid('contracts',r.record_id!),docNo:no,docType:'sales_contract',title:text(f['合同名称'])||no,projectId:project?uuid('projects',project):null,status:text(f['施工要求'])&&debugMode?'effective':'draft',needConstruction:text(f['施工要求'])==='需施工',debugMode:debugMode??'onsite',orderNo:text(f['关联订单'])||null,remark:'目标Base合同关联；ERP详细字段未接入时不能伪造补齐'}})))await this.db.insert(contract).values(part).onConflictDoUpdate({target:contract.id,set:{title:excluded('title'),projectId:excluded('project_id'),status:excluded('status'),needConstruction:excluded('need_construction'),debugMode:excluded('debug_mode'),orderNo:excluded('order_no'),updatedAt:new Date()}});
    counts.contracts=contracts.length;this.counts=counts;this.at=Date.now();return counts;
  }
}
