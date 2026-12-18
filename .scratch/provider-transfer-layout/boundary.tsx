const win = window as any;
win.calls = [];
win.refreshed = 0;
const longName = '新的服务商及执行人员名称用于长文字换行验证LongProviderNameForResponsiveLayout';
const options = Array.from({ length: 71 }, (_, index) => ({
  id: 'option-' + (index + 1),
  name: index === 35 ? longName : '选项人员 ' + String(index + 1).padStart(2, '0'),
  ...(index === 5 ? { unavailableReason: '该飞书账号尚未关联正式服务人员档案，请先维护服务人员账号' } : {}),
}));
const mode = new URLSearchParams(location.search).get('mode');
export const axiosForBackend = {
  get: async (url: string, config: any = {}) => {
    const query = config?.params?.toString
      ? '?' + config.params.toString()
      : config?.params
        ? '?' + new URLSearchParams(config.params).toString()
        : '';
    win.calls.push({ method: 'GET', url: url + query });
    await new Promise(resolve => setTimeout(resolve, 120));
    const requestUrl = new URL(url + query, location.origin);
    const page = Number(requestUrl.searchParams.get('page') ?? '1');
    const pageItems = options.slice((page - 1) * 30, page * 30);
    const pageResult = { items: pageItems, hasMore: page * 30 < options.length };
    if (requestUrl.pathname.endsWith('/providers') || requestUrl.pathname.includes('/provider-staff'))
      return { data: pageResult };
    if (url.endsWith('/assist-debug'))
      return { data: { revision: 9, canAssist: mode !== 'denied', options } };
    return { data: { revision: 8, canTransfer: mode !== 'denied', internalOptions: options, externalState: null } };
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
