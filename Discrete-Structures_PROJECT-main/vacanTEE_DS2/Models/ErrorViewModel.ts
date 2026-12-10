export interface ErrorViewModel {
  requestId: string | null;
  showRequestId: boolean;
  message?: string;
}

export function createErrorViewModel(
  requestId?: string | null,
  message?: string,
): ErrorViewModel {
  const normalizedId = requestId?.trim() || null;
  return {
    requestId: normalizedId,
    showRequestId: Boolean(normalizedId),
    ...(message ? { message } : {}),
  };
}
