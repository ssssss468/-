import type { WorkHistory, WorkMode, WorkPerson, WorkStatus } from '../../../shared/work-orders';

export interface StaffIdentity extends WorkPerson { userId: string; openId: string }
export interface StoredPhoto { id: string; token: string; name: string; mime: string }
export interface UploadedPhoto { buffer: Buffer; originalname: string; mimetype: string; size: number }
export interface WorkTask {
  id: string;
  assignee: StaffIdentity;
  status: 'waiting' | 'accepted' | 'transferred' | 'completed';
  assignedAt: string;
  acceptedAt?: string;
  endedAt?: string;
  notify?: boolean;
  messageId?: string;
}
export interface SiteCheckIn {
  taskId: string;
  at: string;
  latitude: number;
  longitude: number;
  distance: number;
  accuracy: number;
  pilot?: boolean;
}
export interface WorkOrder {
  rowId?: string;
  id: string;
  requestId: string;
  number: string;
  customerId: string;
  projectId: string;
  projectName: string;
  address: string;
  category: string;
  description: string;
  contact: { name: string; phone: string };
  status: WorkStatus;
  mode?: WorkMode;
  checkIn?: SiteCheckIn;
  resolution?: { cause: string; solution: string };
  appointmentAt?: string;
  photos: StoredPhoto[];
  customerPhotos: StoredPhoto[];
  tasks: WorkTask[];
  history: WorkHistory[];
  timeline: { status: 'submitted' | 'accepted' | 'in_progress' | 'completed'; at: string; message?: string }[];
  rating?: { score: number; comment: string };
  createdAt: string;
  updatedAt: string;
}

export interface SiteLocation { latitude: number; longitude: number; radius: number }
export interface CustomerIdentity { id: string; name: string; phone: string }
export interface WorkProject {
  id: string;
  name: string;
  address: string;
  owner?: StaffIdentity;
  candidates: StaffIdentity[];
  site?: SiteLocation;
}

export const activeTask = (ticket: WorkOrder) => ticket.tasks.at(-1);
export const localWorkPilot = () => process.env.NODE_ENV === 'development' &&
  process.env.MIAODA_LOCAL_DEV === '1' && (!process.env.SERVER_HOST || process.env.SERVER_HOST === 'localhost');
export const pilotProject = () => process.env.AISERVICE_WORK_PILOT_PROJECT?.trim();
export const onlineWorkPilot = () => Boolean(pilotProject()) && !localWorkPilot();
export const demoMode = () => process.env.NODE_ENV === 'development' &&
  process.env.MIAODA_LOCAL_DEV === '1' && process.env.AISERVICE_TICKETS_DEMO === 'true';
