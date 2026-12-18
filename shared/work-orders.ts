export type WorkStatus = 'unassigned' | 'waiting' | 'accepted' | 'working' | 'closed';
export type WorkMode = 'remote' | 'onsite';
export type WorkStage = 'intake' | 'coordination' | 'visit';

export interface WorkAppointment {
  start: string;
  end: string;
}

export interface VisitContact { name: string; phone: string; address: string }
export interface WorkVisit { state: 'pending' | 'confirmed'; contact?: VisitContact; radius?: number }

export interface WorkSchedule {
  from: string;
  to: string;
  visits: { id: string; number: string; projectName: string; status: WorkStatus; appointment: WorkAppointment }[];
  busy: WorkAppointment[];
  calendarAvailable: boolean;
}

export const workStatuses: Record<WorkStatus, string> = {
  unassigned: '待派单', waiting: '待接单', accepted: '已接单',
  working: '处理中', closed: '已办结',
};

export interface WorkPerson { id: string; name: string; phone?: string }
export interface WorkTransferProvider { id: string; name: string; staff: Pick<WorkPerson, 'id' | 'name'>[] }
export interface WorkPhoto { id: string; name: string; url: string }
export interface WorkCommunication {
  situation: string;
  arrangement: string;
}

export interface WorkHistory {
  id: string;
  label: string;
  actor: string;
  at: string;
  note?: string;
  communication?: WorkCommunication;
  resolution?: { cause: string; solution: string };
}

export interface WorkProjectProfile {
  projectId: string;
  name: string;
  address: string;
  number: string;
  status: string;
  responsibility: string;
  serviceScope: string;
  services: { id: string; name: string; status: string; scope: string }[];
  serviceNote?: string;
}
export interface WorkListItem {
  id: string;
  number: string;
  projectName: string;
  category: string;
  description: string;
  status: WorkStatus;
  historical: boolean;
  awaitingVisit?: boolean;
  assignee?: WorkPerson;
  updatedAt: string;
}

export type WorkRatingScores = Record<'attitude' | 'technical' | 'timeliness' | 'clarity', number>;
export type WorkRating = { score: number; comment: string; ratedAt?: string } &
  ({ resolved: boolean; scores: WorkRatingScores } | { resolved?: never; scores?: never });

export interface WorkOrderDetail extends WorkListItem {
  rating?: WorkRating;
  address: string;
  projectId: string;
  serviceResponsibility?: string;
  stage: WorkStage;
  contactedAt?: string;
  communication?: WorkCommunication;
  appointment?: WorkAppointment;
  visit?: WorkVisit;
  transferRestricted?: boolean;
  calendarSync?: 'pending' | 'synced';
  contact?: { name: string; phone: string };
  mode?: WorkMode;
  checkIn?: { at: string; distance: number; accuracy: number; pilot?: boolean };
  resolution?: { cause: string; solution: string };
  photos: WorkPhoto[];
  customerPhotos: WorkPhoto[];
  history: WorkHistory[];
  candidates: WorkPerson[];
  transferProviders?: WorkTransferProvider[];
  externalCoordinator?: string;
  canAssignExternal?: boolean;
  canCancelExternal?: boolean;
  transferMessage?: { from: string; note: string };
  transferNotification?: { assignee: string; status: 'sent' | 'pending' };
  canAccept: boolean;
  canAssign: boolean;
  canHandle: boolean;
  canCheckIn: boolean;
  pilot?: boolean;
  demo?: { latitude: number; longitude: number };
}

export interface WorkTransferResult {
  transferred: true;
  notification?: 'sent' | 'pending';
}

export interface WorkArchiveDetail extends WorkListItem {
  createdAt: string;
  visit?: WorkVisit;
  contact: { name: string; phone: string };
  appointment?: WorkAppointment;
  communication?: WorkCommunication;
  history: WorkHistory[];
  tasks: { id: string; assignee: string; stage?: WorkStage; status: string; assignedAt: string; acceptedAt?: string; endedAt?: string }[];
  resolution?: { cause: string; solution: string };
  customerPhotos: WorkPhoto[];
  photos: WorkPhoto[];
}

export type WorkAction = { type: 'accept' } |
  { type: 'assign'; staffId: string; reason: string } |
  { type: 'contact'; communication?: WorkCommunication } |
  { type: 'schedule'; start: string; durationMinutes?: number; communication?: WorkCommunication } |
  { type: 'transferVisit'; providerId: string; staffId: string; note: string; communication?: WorkCommunication } |
  { type: 'requestExternalVisit'; note: string; communication?: WorkCommunication } |
  { type: 'assignExternalVisit'; providerId: string; staffId: string; note?: string } |
  { type: 'cancelExternalVisit'; reason: string } |
  { type: 'retryTransferNotification' } |
  { type: 'cancelVisit'; reason: string } |
  { type: 'mode'; mode: WorkMode } |
  { type: 'checkIn'; latitude: number; longitude: number; accuracy: number };
