import { eq } from 'drizzle-orm';
import { staff } from '../delivery/legacy/database/schema';

const prefix = 'aiservice-employee:';
export const employeeSubject = (staffId: string) => prefix + staffId;
export function employeeStaffId(subject: string) {
  const value = subject.startsWith(prefix) ? subject.slice(prefix.length) : '';
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : null;
}
export function staffForEmployee(subject: string) {
  const id = employeeStaffId(subject);
  return id ? eq(staff.id, id) : eq(staff.platformUserId, subject);
}
export function isAssignedEmployee(assignment: { userId?: unknown; staffId?: unknown }, subject: string) {
  return assignment.userId === subject || !!employeeStaffId(subject) && assignment.staffId === employeeStaffId(subject);
}
