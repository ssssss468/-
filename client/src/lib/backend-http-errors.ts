import { AxiosError, type AxiosResponse } from 'axios';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { getApiErrorMessage } from './api-error';

export function requireSuccessfulResponse(response: AxiosResponse): AxiosResponse {
  if (response.status >= 400) {
    throw new AxiosError(
      getApiErrorMessage({ response }, '请求失败，请稍后重试'),
      response.status < 500 ? AxiosError.ERR_BAD_REQUEST : AxiosError.ERR_BAD_RESPONSE,
      response.config,
      response.request,
      response,
    );
  }
  return response;
}

export function installBackendErrorHandling() {
  axiosForBackend.interceptors.response.use(requireSuccessfulResponse);
}
