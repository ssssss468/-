import { createHmac, timingSafeEqual } from 'node:crypto';

export interface EmployeeSession {
  staffId: string;
  userId: string;
  phoneHash: string;
  expiresAt: number;
}

const audience = 'aiservice:employee:v1';
export function phoneHash(phone: string, secret: string) {
  return createHmac('sha256', secret).update(audience + ':phone:' + phone).digest('base64url');
}
export function issueEmployeeSession(session: EmployeeSession, secret: string) {
  if (secret.length < 32) throw new Error('员工登录签名未配置');
  const payload = Buffer.from(JSON.stringify({ ...session, audience })).toString('base64url');
  return payload + '.' + createHmac('sha256', secret).update(audience + ':' + payload).digest('base64url');
}
export function readEmployeeSession(value: unknown, secret: string, now = Date.now()): EmployeeSession | null {
  if (secret.length < 32 || typeof value !== 'string' || value.length > 1024) return null;
  const [payload, signature, extra] = value.split('.');
  if (!payload || !signature || extra !== undefined || !/^[\w-]+$/.test(payload) || !/^[\w-]+$/.test(signature)) return null;
  const expected = createHmac('sha256', secret).update(audience + ':' + payload).digest();
  const provided = Buffer.from(signature, 'base64url');
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null;
  try {
    const saved = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as EmployeeSession & { audience?: unknown };
    if (saved.audience !== audience || typeof saved.staffId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(saved.staffId) ||
      typeof saved.userId !== 'string' || !saved.userId || saved.userId.length > 128 ||
      typeof saved.phoneHash !== 'string' || !Number.isFinite(saved.expiresAt) ||
      saved.expiresAt <= now || saved.expiresAt > now + 8 * 3600000 + 60000) return null;
    return { staffId: saved.staffId, userId: saved.userId, phoneHash: saved.phoneHash, expiresAt: saved.expiresAt };
  } catch { return null; }
}

export function normalizeEmployeePhone(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 32) return null;
  const digits = value.replace(/[\s()+-]/g, '').replace(/^(?:0086|86)(?=1[3-9]\d{9}$)/, '');
  return /^1[3-9]\d{9}$/.test(digits) ? digits : null;
}
