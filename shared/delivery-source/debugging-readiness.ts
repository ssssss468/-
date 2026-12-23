export interface DebuggingReadiness {
  ready: boolean;
  reasons: string[];
  preserved?: boolean;
}

export function debuggingReadinessBlocked(doc: {
  readiness?: DebuggingReadiness;
}): boolean {
  if (doc.readiness?.preserved) return false;
  return doc.readiness?.ready === false;
}
