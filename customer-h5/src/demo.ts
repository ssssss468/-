import { ApiError, type CustomerApi, type Project, type Ticket } from './api';

const PHONE = '13800138000';
const CODE = '123456';
const session = { maskedPhone: '138****8000', phone: PHONE, contactName: '陈晓' };
const contact = { name: session.contactName, phone: PHONE };
const inProgressContact = { name: '李工（演示）', phone: '400-000-0000' };
const completedContact = { name: '周工（演示）', phone: '400-000-0000' };
const demoResolution = {
  cause: '停车场控制器的网线接头松动，导致设备和管理平台之间的连接中断。',
  solution: '重新接插并固定网线，恢复设备连接，现场验证进出场和后台状态均正常。',
};
const PREFIX = 'aiservice.customer.demo.';
const projects: Project[] = [
  { id: 'north', name: '科创中心停车场', address: '演示园区 · 北区' },
  { id: 'east', name: '滨江广场停车场', address: '演示园区 · 东区' },
];

function demoTickets(): Ticket[] {
  const at = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3600000).toISOString();
  return [
    {
      id: 'demo-progress', number: 'AS-DEMO-002', projectName: projects[0].name,
      category: '设备故障', description: '出口道闸识别车牌后未抬杆。',
      status: 'in_progress', createdAt: at(24), updatedAt: at(2),
      appointmentAt: at(-24), attachments: [],
      contact, serviceContact: inProgressContact,
      timeline: [
        { status: 'submitted', at: at(24) },
        { status: 'accepted', at: at(22), message: '服务人员已接单。' },
        { status: 'in_progress', at: at(2), message: '已安排上门检查，请留意预约时间。' },
      ],
    },
    {
      id: 'demo-completed', number: 'AS-DEMO-001', projectName: projects[1].name,
      category: '软件异常', description: '停车场管理页面显示设备离线。',
      status: 'completed', createdAt: at(48), updatedAt: at(25), attachments: [],
      contact, serviceContact: completedContact, resolution: demoResolution,
      timeline: [
        { status: 'submitted', at: at(48) },
        { status: 'accepted', at: at(46) },
        { status: 'in_progress', at: at(32) },
        { status: 'completed', at: at(25), message: '已恢复设备连接并确认运行正常。' },
      ],
    },
  ];
}

function getSession() {
  return sessionStorage.getItem(PREFIX + 'session') === '1'
    ? session
    : null;
}

function requireSession() {
  if (!getSession()) throw new ApiError('请先登录。', 401);
}

function loadTickets(): Ticket[] {
  const stored = localStorage.getItem(PREFIX + 'tickets');
  if (stored) {
    const tickets: Ticket[] = JSON.parse(stored);
    return tickets.map((ticket) => {
      if (ticket.id === 'demo-progress') return { ...ticket, contact, serviceContact: inProgressContact };
      if (ticket.id === 'demo-completed') return { ...ticket, contact, serviceContact: completedContact, resolution: demoResolution };
      return ticket;
    });
  }
  const tickets = demoTickets();
  saveTickets(tickets);
  return tickets;
}

function saveTickets(tickets: Ticket[]) {
  localStorage.setItem(PREFIX + 'tickets', JSON.stringify(tickets));
}

export const demoApi: CustomerApi = {
  async session() { return getSession(); },
  async sendCode(phone) {
    if (phone !== PHONE) throw new ApiError('请使用页面显示的演示手机号。', 400);
    return { retryAfterSeconds: 60 };
  },
  async login(phone, code) {
    if (phone !== PHONE || code !== CODE) throw new ApiError('手机号或验证码有误，请核对演示账号。', 400);
    sessionStorage.setItem(PREFIX + 'session', '1');
    return session;
  },
  async logout() { sessionStorage.removeItem(PREFIX + 'session'); },
  async projects() { requireSession(); return projects; },
  async tickets() { requireSession(); return loadTickets(); },
  async ticket(id) {
    requireSession();
    const ticket = loadTickets().find((entry) => entry.id === id);
    if (!ticket) throw new ApiError('这张工单暂时无法查看。', 404);
    return ticket;
  },
  async createTicket(input) {
    requireSession();
    const tickets = loadTickets();
    const existing = tickets.find((ticket) => ticket.id === input.requestId);
    if (existing) return existing;
    const project = projects.find((entry) => entry.id === input.projectId);
    if (!project) throw new ApiError('请选择可报修的项目。', 400);
    const at = new Date().toISOString();
    const ticket: Ticket = {
      id: input.requestId,
      number: 'AS-DEMO-' + input.requestId.slice(0, 8).toUpperCase(),
      projectName: project.name,
      category: input.category,
      description: input.description,
      contact: input.contact,
      status: 'submitted',
      createdAt: at,
      updatedAt: at,
      attachments: input.files.map((file) => ({ name: file.name })),
      timeline: [{ status: 'submitted', at, message: '报修申请已提交。' }],
    };
    saveTickets([ticket, ...tickets]);
    return ticket;
  },
  async confirmVisit() { throw new ApiError('请使用工单联调入口确认上门信息。', 400); },
  async rateTicket(id, score, comment) {
    requireSession();
    const tickets = loadTickets();
    const ticket = tickets.find((entry) => entry.id === id);
    if (!ticket || ticket.status !== 'completed') throw new ApiError('工单办结后可以评价。', 409);
    ticket.rating ??= { score, comment };
    saveTickets(tickets);
    return ticket;
  },
};
