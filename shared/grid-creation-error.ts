export function canReplaceGridCreationRequest(error: unknown): boolean {
  const response = (error as {
    response?: { status?: number; data?: { creationMayExist?: boolean; error?: { creationMayExist?: boolean } } };
  })?.response;
  return Boolean(response && [400, 403].includes(response.status || 0) &&
    !response.data?.creationMayExist && !response.data?.error?.creationMayExist);
}
