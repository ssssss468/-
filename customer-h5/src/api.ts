export interface Session {
  maskedPhone: string;
  phone: string;
  contactName?: string;
  workEnvironment?: 'demo' | 'pilot';
}

export interface Contact {
  name: string;
  phone: string;
}

export interface ServiceContact {
  name: string;
  phone?: string;
}
export interface Project { id: string; name: string; address: string }
export interface Attachment { name: string; url?: string }

export const categories = ['设备故障', '软件异常', '其他问题'] as const;
export type Category = typeof categories[number];
export const statuses = {
  submitted: '已提交',
  accepted: '已受理',
  in_progress: '处理中',
  completed: '已完成',
} as const;
export type Status = keyof typeof statuses;

export interface Ticket {
  id: string;
  number: string;
  projectName: string;
  category: Category;
  description: string;
  status: Status;
  createdAt: string;
  updatedAt: string;
  appointmentAt?: string;
  visit?: { state: 'pending' | 'confirmed'; contact?: { name: string; phone: string; address: string }; radius?: number };
  visitToken?: string;
  visitAddresses?: { id: string; label: string; address: string; hasLocation: boolean }[];
  contact?: Contact;
  serviceContact?: ServiceContact;
  resolution?: {
    cause?: string;
    solution?: string;
  };
  communications?: { at: string; situation: string; arrangement: string }[];
  attachments: Attachment[];
  timeline: { status: Status; at: string; message?: string }[];
  rating?: { score: number; comment: string };
}

export interface TicketInput {
  projectId: string;
  category: Category;
  description: string;
  contact: Contact;
  files: File[];
  requestId: string;
}

export interface VisitConfirmation { token: string; choice: string; name: string; phone: string; address?: string; latitude?: number; longitude?: number; accuracy?: number }

export interface CustomerApi {
  session(): Promise<Session | null>;
  sendCode(phone: string): Promise<{ retryAfterSeconds: number }>;
  login(phone: string, code: string): Promise<Session>;
  logout(): Promise<void>;
  projects(): Promise<Project[]>;
  tickets(): Promise<Ticket[]>;
  ticket(id: string): Promise<Ticket>;
  createTicket(input: TicketInput): Promise<Ticket>;
  confirmVisit(id: string, input: VisitConfirmation): Promise<Ticket>;
  rateTicket(id: string, score: number, comment: string): Promise<Ticket>;
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const apiBase = (import.meta.env.VITE_CUSTOMER_API_BASE || '/api/customer').replace(/\/+$/, '');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiBase + path, {
    ...init,
    signal: AbortSignal.timeout(init?.method === 'POST' ? 45000 : 18000),
    credentials: 'include',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = typeof body?.message === 'string' ? body.message : '服务暂时无法完成此操作，请稍后重试。';
    throw new ApiError(message, response.status);
  }

  return response.status === 204 ? undefined as T : response.json();
}

function json(body: object): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export const liveApi: CustomerApi = {
  async session() {
    try {
      return await request<Session>('/session');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
  sendCode: (phone) => request('/auth/sms', json({ phone })),
  login: (phone, code) => request('/auth/login', json({ phone, code })),
  logout: () => request('/auth/logout', { method: 'POST' }),
  projects: () => request('/projects'),
  tickets: () => request('/tickets'),
  ticket: (id) => request('/tickets/' + encodeURIComponent(id)),
  createTicket(input) {
    const body = new FormData();
    body.set('projectId', input.projectId);
    body.set('category', input.category);
    body.set('description', input.description);
    body.set('contactName', input.contact.name);
    body.set('contactPhone', input.contact.phone);
    body.set('requestId', input.requestId);
    input.files.forEach((file) => body.append('files', file));
    return request('/tickets', { method: 'POST', body });
  },
  confirmVisit: (id, input) => request('/tickets/' + encodeURIComponent(id) + '/visit-confirmation', json(input)),
  rateTicket: (id, score, comment) => request('/tickets/' + encodeURIComponent(id) + '/rating', json({ score, comment })),
};
