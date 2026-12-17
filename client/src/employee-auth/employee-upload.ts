import { getDataloom } from '@lark-apaas/client-toolkit/dataloom';
import { getDefaultBucketId } from '@lark-apaas/client-toolkit/tools/storage';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { getEmployeeAuthMode, getEmployeeUploadPrefix } from './employee-http';

interface UploadedEmployeeFile { id: string; file_path: string; bucket_id: string; download_url: string }
export async function uploadEmployeeAwareFile(file: File, path?: string): Promise<{ data: UploadedEmployeeFile; error: null }> {
  if (getEmployeeAuthMode() !== 'sms') {
    const store = await getDataloom();
    const result = await store.storage.from(getDefaultBucketId()).uploadFile(file, path ? { filePath: path } : undefined);
    if (result.error) throw result.error;
    if (!result.data) throw new Error('附件上传未返回文件信息');
    return { data: result.data, error: null };
  }
  if (!path) {
    const prefix = getEmployeeUploadPrefix();
    if (!prefix) throw new Error('上传身份尚未就绪，请重新登录');
    path = prefix + crypto.randomUUID() + '-' + file.name.replace(/[^\p{L}\p{N}._-]/gu, '_');
  }
  const body = new FormData();
  body.append('filePath', path); body.append('file', file);
  const response = await http.post<UploadedEmployeeFile>(
    '/api/employee-files/upload', body,
  );
  return { data: response.data, error: null };
}
