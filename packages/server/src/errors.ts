import type { Response } from 'express';
import type { ApiError, ApiErrorCode } from '@grimix/shared';

/** An error that maps directly to an `ApiError` response. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function sendError(
  res: Response,
  status: number,
  code: ApiErrorCode,
  message: string,
): Response {
  const body: ApiError = { error: { code, message } };
  return res.status(status).json(body);
}
