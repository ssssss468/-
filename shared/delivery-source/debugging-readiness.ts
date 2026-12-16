export interface DebuggingReadiness {
  ready: boolean;
  reasons: string[];
  preserved?: boolean;
}

export function debuggingReadinessBlocked(doc: {
  status: string;
  readiness?: DebuggingReadiness;
}): boolean {
  if (doc.readiness?.preserved) return false;
  return doc.status === 'pending_debug_approval' || doc.readiness?.ready === false;
}
