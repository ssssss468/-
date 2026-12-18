import { AxiosError, type AxiosResponse } from 'axios';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { getApiErrorMessage } from './api-error';
import { getEmployeeAuthMode } from '../employee-auth/employee-http';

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
  axiosForBackend.interceptors.request.use(config => {
    if (getEmployeeAuthMode() === 'sms') config.meta = { ...config.meta, autoJumpToLogin: false };
    return config;
  });
  axiosForBackend.interceptors.response.use(requireSuccessfulResponse);
  axiosForBackend.interceptors.response.use(undefined, error => {
    if (getEmployeeAuthMode() === 'sms' && error.response?.status === 401)
      window.dispatchEvent(new Event('employee-session-expired'));
    return Promise.reject(error);
  });
}
