import { resolveAppUrl } from '@lark-apaas/client-toolkit/utils/resolveAppUrl';
import { employeeApiBase } from './employee-http';

const portal = () => (window as unknown as { __platform__?: { employeePortal?: boolean } }).__platform__?.employeePortal === true;
export function employeePageUrl(path: string) {
  return portal() ? window.location.origin + employeeApiBase() + path : resolveAppUrl(path);
}
export function customerPageUrl(path: string) {
  return portal() ? 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj' + path : resolveAppUrl(path);
}
