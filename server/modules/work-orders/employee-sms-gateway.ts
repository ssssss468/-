import { ServiceUnavailableException } from '@nestjs/common';

export function employeeSmsGateway() {
  const configured = process.env.AILIANKE_TRANSFER_BASE_URL;
  let base: URL;
  try { base = new URL(configured || ''); }
  catch { throw new ServiceUnavailableException('员工短信网关尚未配置。'); }
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash)
    throw new ServiceUnavailableException('员工短信网关配置无效。');
  const templateId = process.env.SMS_TEMPLATE_ID || 'SMS_109370005';
  if (!/^SMS_\d+$/.test(templateId)) throw new ServiceUnavailableException('员工短信模板配置无效。');
  return { url: base.toString().replace(/\/+$/, '') + '/sms/sendText', templateId };
}

export async function sendEmployeeSms(phone: string, code: string, gateway = employeeSmsGateway()) {
  const response = await fetch(gateway.url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, templateId: gateway.templateId, params: { name: code } }),
    redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Employee SMS gateway HTTP failure');
  const result: unknown = await response.json();
  if (!result || typeof result !== 'object' || !('success' in result) || result.success !== true)
    throw new Error('Employee SMS gateway did not accept the request');
}

export async function employeeSmsGatewayStatus() {
  if (process.env.AISERVICE_SMS_ACCESS_KEY_ID && process.env.AISERVICE_SMS_ACCESS_KEY_SECRET
    && process.env.AISERVICE_SMS_SIGN && process.env.AISERVICE_SMS_TEMPLATE) {
    return {
      configured: true, provider: 'aliyun', transportReachable: null,
      templateId: process.env.AISERVICE_SMS_TEMPLATE,
    };
  }
  const gateway = employeeSmsGateway();
  try {
    const response = await fetch(gateway.url, {
      method: 'GET', redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    return { configured: true, transportReachable: true, httpStatus: response.status, templateId: gateway.templateId };
  } catch {
    return { configured: true, transportReachable: false, httpStatus: null, templateId: gateway.templateId };
  }
}
