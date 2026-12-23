import { resolveAppUrl } from '@lark-apaas/client-toolkit/utils/resolveAppUrl';
import { employeeApiBase } from './employee-http';

const portal = () => (window as unknown as { __platform__?: { employeePortal?: boolean } }).__platform__?.employeePortal === true;
export function employeePageUrl(path: string) {
  return portal() ? window.location.origin + employeeApiBase() + path : resolveAppUrl(path);
}
const CUSTOMER_PORTAL_APP = 'https://m9odojouw5.feishuapp.com/app/app_17m3k7g91jy';
export function customerPageUrl(path: string) {
  return CUSTOMER_PORTAL_APP + path;
}
