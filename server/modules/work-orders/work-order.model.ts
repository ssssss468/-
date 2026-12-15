import type { VisitContact, WorkCommunication, WorkHistory, WorkMode, WorkPerson, WorkProjectProfile, WorkStage, WorkStatus } from '../../../shared/work-orders';
import type { DispatchSource } from '@shared/api.interface';
import type { DispatchDelivery, ExternalDispatch } from './external-dispatch';

export interface StaffIdentity extends WorkPerson { userId: string; openId: string; providerId?: string }
export interface StoredPhoto { id: string; token: string; name: string; mime: string }
export interface UploadedPhoto { buffer: Buffer; originalname: string; mimetype: string; size: number }
export interface WorkTask {
  id: string;
  assignee: StaffIdentity;
  status: 'waiting' | 'accepted' | 'transferred' | 'completed' | 'cancelled';
  assignedAt: string;
  stage?: WorkStage;
  contactedAt?: string;
  communication?: WorkCommunication;
  transferMessage?: { from: string; note: string };
  originatingProviderId?: string;
  acceptedAt?: string;
  endedAt?: string;
  notify?: boolean;
  synced?: string;
  messageId?: string;
  acceptedCardPending?: boolean;
}
export type WorkRatingScores = Record<'attitude' | 'technical' | 'timeliness' | 'clarity', number>;
export type WorkRating = { score: number; comment: string; ratedAt?: string } &
  ({ resolved: boolean; scores: WorkRatingScores } | { resolved?: never; scores?: never });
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
  serviceResponsibility?: string;
  address: string;
  category: string;
  description: string;
  contact: { name: string; phone: string };
  status: WorkStatus;
  mode?: WorkMode;
  checkIn?: SiteCheckIn;
  resolution?: { cause: string; solution: string };
  appointmentAt?: string;
  appointmentEnd?: string;
  visit?: { token: string; confirmed?: LocatedVisitContact };
  previousVisit?: LocatedVisitContact;
  calendar?: { requestId: string; pending: boolean; eventId?: string; calendarId?: string; creation?: { start: string; end: string }; applied?: { start: string; end: string; openId: string } };
  photos: StoredPhoto[];
  customerPhotos: StoredPhoto[];
  tasks: WorkTask[];
  history: WorkHistory[];
  syncedHistory?: number;
  externalDispatch?: ExternalDispatch;
  externalDeliveries?: DispatchDelivery[];
  timeline: { status: 'submitted' | 'accepted' | 'in_progress' | 'completed'; at: string; message?: string }[];
  rating?: WorkRating;
  createdAt: string;
  updatedAt: string;
}

type LocatedVisitContact = VisitContact & { site: SiteLocation; confirmedAt: string };
export interface SiteLocation { latitude: number; longitude: number; radius: number }
export interface CustomerIdentity { id: string; name: string; phone: string; projectScope?: string; excludeDemoProjects?: boolean }
export interface WorkProject {
  id: string;
  name: string;
  address: string;
  owner?: StaffIdentity;
  ownerSource?: DispatchSource;
  profile?: Pick<WorkProjectProfile, 'number' | 'status' | 'responsibility' | 'serviceScope'>;
  site?: SiteLocation;
  checkInRadius?: number;
}

export const activeTask = (ticket: WorkOrder) => ticket.status === 'unassigned' ? undefined : ticket.tasks.at(-1);
export function transferMessage(ticket: WorkOrder) {
  const task = activeTask(ticket);
  if (task?.transferMessage) return task.transferMessage;
  // Recover the handoff from the history of work orders transferred before it was stored on the task.
  const event = ticket.history.find((entry) => entry.at === task?.assignedAt && entry.label === '转派上门');
  const note = event?.note?.split(' · ').slice(2).join(' · ');
  return note ? { from: event.actor, note } : undefined;
}
export const taskStage = (ticket: WorkOrder): WorkStage => activeTask(ticket)?.stage ??
  (ticket.mode === 'onsite' && (ticket.appointmentAt || ticket.checkIn) ? 'visit' : 'intake');

export function appointment(ticket: WorkOrder) {
  const start = ticket.appointmentAt;
  if (!start || !Number.isFinite(Date.parse(start))) return undefined;
  return { start, end: ticket.appointmentEnd ?? new Date(Date.parse(start) + 3600000).toISOString() };
}
export const localWorkPilot = () => process.env.NODE_ENV === 'development' &&
  process.env.MIAODA_LOCAL_DEV === '1' && (!process.env.SERVER_HOST || process.env.SERVER_HOST === 'localhost');
export const pilotStaff = () => (process.env.AISERVICE_WORK_PILOT_STAFF ?? '').split(',').map((id) => id.trim()).filter((id) => /^rec[A-Za-z0-9]+$/.test(id));
export const configuredPilotProject = () => process.env.AISERVICE_WORK_PILOT_PROJECT?.trim();
export const productionWork = () => process.env.AISERVICE_WORK_MODE === 'production';
export const pilotProject = () => productionWork() ? undefined : configuredPilotProject();
export const onlineWorkPilot = () => Boolean(pilotProject()) && !localWorkPilot();
export const demoMode = () => process.env.NODE_ENV === 'development' &&
  process.env.MIAODA_LOCAL_DEV === '1' && process.env.AISERVICE_TICKETS_DEMO === 'true';
