const win = window as any;
win.calls = [];
win.refreshed = 0;
const options = [{ id: 'new', name: '新的服务商及执行人员名称用于长文字换行验证LongProviderNameForResponsiveLayout' }];
const mode = new URLSearchParams(location.search).get('mode');
export const axiosForBackend = {
  get: async (url: string) => {
    win.calls.push({ method: 'GET', url });
    await new Promise(resolve => setTimeout(resolve, 120));
    if (url.endsWith('/providers') || url.includes('/provider-staff'))
      return { data: { items: options } };
    if (url.endsWith('/assist-debug'))
      return { data: { revision: 9, canAssist: mode !== 'denied', options } };
    return { data: { revision: 8, canTransfer: mode !== 'denied', internalOptions: options, externalState: 'none' } };
  },
  post: async (url: string, body: unknown) => {
    win.calls.push({ method: 'POST', url, body });
    await new Promise(resolve => setTimeout(resolve, 250));
    if (mode === 'conflict') throw { response: { status: 409, data: { message: '工单已被其他人修改，请刷新后重试' } } };
    return { data: {} };
  },
  put: async (url: string, body: unknown) => {
    win.calls.push({ method: 'PUT', url, body });
    await new Promise(resolve => setTimeout(resolve, 250));
    return { data: {} };
  },
};
