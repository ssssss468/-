require('./register-server-ts.cjs');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { licenseAttachmentsError, licenseFileSizeError, LICENSE_FILE_MAX_BYTES } = require('../shared/delivery-source/license-attachments.ts');
const { LicenseSubsystemSourceService } = require('../server/modules/delivery/legacy/modules/subsystem/license-subsystem-source.service.ts');
const { LicenseController } = require('../server/modules/delivery/legacy/modules/subsystem/license.controller.ts');
const { licenseFlowLog } = require('../server/modules/delivery/legacy/database/schema.ts');
const { LicenseFilesService } = require('../server/modules/delivery/legacy/modules/subsystem/license-files.service.ts');
const { LicenseInputSourceService } = require('../server/modules/delivery/legacy/modules/subsystem/license-input-source.service.ts');

async function main() {
  const prefix = 'software-licenses/tester/';
  assert.match(licenseFileSizeError(0), /空文件/);
  assert.match(licenseFileSizeError(LICENSE_FILE_MAX_BYTES + 1), /40MB/);
  assert.equal(licenseFileSizeError(LICENSE_FILE_MAX_BYTES), null);
  const originalLoad = Module._load;
  let uploads = 0;
  let fail = false;
  Module._load = function(name, ...rest) {
    if (name === '@client/src/employee-auth/employee-upload') return {
      uploadEmployeeAwareFile: async (file, filePath) => {
        uploads++;
        if (fail) return { error: Error('controlled storage failure') };
        assert(file instanceof File);
        assert(filePath.startsWith(prefix));
        return { error: null, data: { file_path: filePath, download_url: 'https://files.example.test/proof.pdf' } };
      },
    };
    return originalLoad.call(this, name, ...rest);
  };
  const { uploadLicenseAttachment } = require('../client/src/delivery/legacy/pages/licenses/license-file-upload.ts');
  Module._load = originalLoad;
  await assert.rejects(uploadLicenseAttachment(new File([], 'empty.pdf'), prefix), /空文件/);
  assert.equal(uploads, 0);
  const uploaded = await uploadLicenseAttachment(new File(['controlled file'], '证明.pdf', { type: 'application/pdf' }), prefix);
  assert.equal(uploaded.name, '证明.pdf');
  assert.equal(uploaded.size, 15);
  assert.equal(licenseAttachmentsError([uploaded], prefix), null);
  assert.match(licenseAttachmentsError([uploaded, uploaded], prefix), /重复/);
  assert.match(licenseAttachmentsError([{ ...uploaded, filePath: 'software-licenses/another/file' }], prefix), /当前申请人/);
  assert.match(licenseAttachmentsError([{ ...uploaded, url: 'javascript:alert(1)' }], prefix), /地址/);
  assert.match(licenseAttachmentsError([{ ...uploaded, size: 0 }], prefix), /空文件/);
  assert.match(licenseAttachmentsError([{}], prefix), /名称/);
  fail = true;
  await assert.rejects(uploadLicenseAttachment(new File(['next'], 'next.pdf'), prefix), /controlled storage failure/);

  let row = { record_id: 'recActual', fields: { 业务系统名称: '正式停车场', 软件类型: 'ACMS', 软件系统: '停车收费系统', 业务系统parkcode: 'PARK-1', 所属项目: ['recProject'], 演示数据: false } };
  let project = { record_id: 'recProject', fields: { 项目名称: '真实所属项目', 演示数据: false } };
  const source = new LicenseSubsystemSourceService({ get: async key => key === 'projects' ? project : row }, {
    list: async query => { assert.equal(query.demo, false); return { items: [], hasMore: false }; },
  });
  await source.list({ demo: true });
  const basePayload = { subsystem_id: 'recActual', subsystem_ref: { source: 'base', id: 'recActual' }, pro_name: '伪造名称', software_type: 0, park_code: '伪造编码', related_project_name: '伪造所属项目', related_project_id: 'recProject', software_system: '停车收费系统' };
  const resolved = await source.resolve(basePayload);
  assert.equal(resolved.legacyId, null);
  assert.equal(resolved.payload.pro_name, '正式停车场');
  assert.equal(resolved.payload.park_code, 'PARK-1');
  assert.equal(resolved.payload.related_project_name, '真实所属项目');
  assert.equal(resolved.payload.related_project_id, 'recProject');
  assert.equal(resolved.payload.software_system, '停车收费系统');
  assert.equal(resolved.payload.subsystem_ref.source, 'base');
  await assert.rejects(source.resolve({ ...basePayload, related_project_id: 'recOtherProject' }), /不属于关联项目/);
  const changed = await source.resolve({ ...basePayload, software_type: 1 });
  assert.equal(changed.payload.software_type, 1);
  assert.equal(changed.payload.archive_software_type, 'ACMS');
  await assert.rejects(source.resolve({ ...basePayload, software_type: 99 }), /字典映射/);
  await assert.rejects(source.resolve({ ...basePayload, subsystem_id: 'recAnother' }), /引用无效/);
  row.fields.演示数据 = true;
  await assert.rejects(source.resolve(basePayload), /不可用于申请/);
  row.fields.演示数据 = false;
  row.fields.所属项目 = [];
  await assert.rejects(source.resolve(basePayload), /不属于关联项目/);
  assert.equal((await source.resolve({ ...basePayload, related_project_id: undefined })).payload.related_project_id, undefined);
  row.fields.所属项目 = ['recProject'];
  project.fields.项目名称 = '';
  await assert.rejects(source.resolve(basePayload), /所属项目/);
  project.fields.项目名称 = '真实所属项目';
  project.fields.演示数据 = true;
  await assert.rejects(source.resolve(basePayload), /所属项目/);
  project.fields.演示数据 = false;

  let saved;
  let inserts = 0;
  let launches = 0;
  const db = {
    execute: async () => {},
    transaction: async operation => operation(db),
    update: () => ({ set: values => ({ where: () => ({ returning: async () => {
      saved = { ...saved, ...values };
      return [{ id: saved.id }];
    } }) }) }),
    select: () => ({ from: table => ({ where: () => table === licenseFlowLog ? { orderBy: async () => [] } : Object.assign(Promise.resolve(saved ? [saved] : []), {
      orderBy: () => ({ limit: async () => [] }),
    }) }) }),
    insert: () => ({ values: values => ({ returning: async () => {
      inserts++;
      saved = { ...values, id: 'apply-base', createdAt: new Date(), remark: null };
      return [saved];
    } }) }),
  };
  let metadata = { filePath: uploaded.filePath, metadata: { contentLength: String(uploaded.size) }, downloadURL: uploaded.url };
  const fileService = new LicenseFilesService({ getFileMetadata: async () => metadata });
  const trusted = await fileService.verify([{ ...uploaded, url: 'https://untrusted.example.test/forged.pdf' }], 'tester');
  assert.equal(trusted[0].url, uploaded.url);
  metadata.metadata.contentLength = '0';
  await assert.rejects(fileService.verify([uploaded], 'tester'), /空文件/);
  metadata.metadata.contentLength = String(LICENSE_FILE_MAX_BYTES + 1);
  await assert.rejects(fileService.verify([uploaded], 'tester'), /40MB/);
  metadata.metadata.contentLength = String(uploaded.size + 1);
  await assert.rejects(fileService.verify([uploaded], 'tester'), /不一致/);
  metadata = null;
  await assert.rejects(fileService.verify([uploaded], 'tester'), /不存在/);
  metadata = { filePath: uploaded.filePath, metadata: { contentLength: String(uploaded.size) }, downloadURL: uploaded.url };
  source.contractFields = async () => ({ seller_user: '销售', contract_code: 'DEMO' });
  const controller = new LicenseController(db, {
    preflight: async () => ({ missing: [], errors: [] }),
    createInstance: async () => { launches++; },
  }, source, fileService,
    new LicenseInputSourceService(db), { searchCurrent: async () => ({ phone: '13000000000', departments: ['od_fixture'], departmentName: '测试部' }) });
  const payload = { ...basePayload, apply_type: 0, seller_user: '销售', service_company: '服务单位', contract_code: 'DEMO',
    resign_type: 0, mac_addr: '00:11:22:33:44:55', expire_time: -1, equipment_brand: 1, file_list: [uploaded] };
  await controller.submit(payload, { userContext: { userId: 'tester', userName: '测试人' } });
  assert.equal(saved.subsystemId, null);
  assert.equal(saved.applyPayload.subsystem_ref.id, 'recActual');
  assert.equal(saved.applyPayload.subsystem_ref.source, 'base');
  assert.deepEqual(saved.applyPayload.file_list, [uploaded]);
  assert.equal(saved.proName, '正式停车场');
  assert.equal(saved.parkCode, 'PARK-1');
  assert.equal(saved.applyPayload.related_project_name, '真实所属项目');
  const reopened = await controller.detail({ id: saved.id });
  assert.deepEqual(reopened.data.license_data.file_list, [uploaded]);
  assert.equal(reopened.data.license_data.subsystem_ref.id, 'recActual');
  assert.equal(reopened.data.license_data.pro_service_company, '服务单位');
  assert.equal(reopened.data.license_data.contract_no, 'DEMO');
  assert.equal(reopened.data.license_data.mac, '00:11:22:33:44:55');
  assert.equal(reopened.data.license_data.reg_type, '首次注册');
  assert.equal(reopened.data.license_data.related_project_name, '真实所属项目');
  await assert.rejects(controller.submit({ ...payload, file_list: [{ ...uploaded, filePath: 'software-licenses/other/file' }] },
    { userContext: { userId: 'tester', userName: '测试人' } }), /当前申请人/);
  const legacyId = 'cda3cdca-5fca-4213-a1f2-0554941aec9b';
  const beforeInserts = inserts;
  const beforeLaunches = launches;
  await assert.rejects(controller.submit({ ...payload, subsystem_id: legacyId, subsystem_ref: undefined },
    { userContext: { userId: 'tester', userName: '测试人' } }), /新申请必须选择正式Base/);
  assert.equal(inserts, beforeInserts);
  assert.equal(launches, beforeLaunches);
  saved = { ...saved, id: 'legacy-apply', subsystemId: legacyId, applyStatus: 0,
    applyPayload: { ...saved.applyPayload, subsystem_id: legacyId, subsystem_ref: undefined, related_project_name: '历史项目名称' } };
  const legacyDetail = await controller.detail({ id: 'legacy-apply' });
  assert.equal(legacyDetail.data.license_data.subsystem_id, legacyId);
  assert.equal(legacyDetail.data.license_data.related_project_name, '历史项目名称');
  await controller.relaunch({ id: 'legacy-apply' }, { userContext: { userId: 'tester', userName: '测试人' } });
  assert.equal(launches, beforeLaunches + 1);
  assert.equal(saved.subsystemId, legacyId);
  console.log('PASS license attachments/source: controlled File upload, 0KB/40MB, scoped metadata, canonical Base project, new UUID rejection before writes, legacy detail/relaunch compatibility, persisted files/source');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
