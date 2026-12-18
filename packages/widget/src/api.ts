/**
 * Tiny client for the Grimix backend (`POST /challenge`, `POST /complete`).
 *
 * Responses are checked with small hand-written validators instead of the shared zod
 * schemas: zod would add tens of KB to the initial widget bundle. A unit test cross-checks
 * these validators against the zod schemas from `@grimix/shared`.
 */
import {
  CHALLENGE_IDS,
  MAX_STEPS,
  MIN_STEPS,
  type ChallengeId,
  type ChallengeResponse,
  type CompleteRequest,
  type CompleteResponse,
  type GrimixRequestDetail,
} from '@grimix/shared';

export type ApiEndpoint = GrimixRequestDetail['endpoint'];

/** An API call failed. `status` is 0 for network errors / invalid responses. */
export class ApiRequestError extends Error {
  override name = 'ApiRequestError';
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value) && !isNaN(Date.parse(value));
}

function isChallengeId(value: unknown): value is ChallengeId {
  return typeof value === 'string' && (CHALLENGE_IDS as readonly string[]).includes(value);
}

/** Returns the response if it matches `ChallengeResponse`, otherwise null. */
export function parseChallengeResponse(value: unknown): ChallengeResponse | null {
  if (!isRecord(value)) return null;
  const { challengeId, steps, holdMs, expiresAt } = value;
  if (typeof challengeId !== 'string' || !UUID_RE.test(challengeId)) return null;
  if (!Array.isArray(steps) || steps.length < MIN_STEPS || steps.length > MAX_STEPS) return null;
  if (!steps.every(isChallengeId)) return null;
  if (typeof holdMs !== 'number' || !Number.isInteger(holdMs) || holdMs <= 0) return null;
  if (!isIsoDate(expiresAt)) return null;
  return { challengeId, steps: [...steps], holdMs, expiresAt };
}

/** Returns the response if it matches `CompleteResponse`, otherwise null. */
export function parseCompleteResponse(value: unknown): CompleteResponse | null {
  if (!isRecord(value)) return null;
  const { token, expiresAt } = value;
  if (typeof token !== 'string' || token.length === 0) return null;
  if (!isIsoDate(expiresAt)) return null;
  return { token, expiresAt };
}

/** Extracts `{ error: { code, message } }` from an error response body. */
export function parseApiError(value: unknown): { code: string; message: string } | null {
  if (!isRecord(value) || !isRecord(value.error)) return null;
  const { code, message } = value.error;
  if (typeof code !== 'string' || typeof message !== 'string') return null;
  return { code, message };
}

function byteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

/** Joins the base URL and an endpoint without doubling slashes. */
export function endpointUrl(apiUrl: string, endpoint: ApiEndpoint): string {
  return `${apiUrl.replace(/\/+$/, '')}${endpoint}`;
}

export interface ApiClientOptions {
  apiUrl: string;
  /** Called once per request (including failed ones) for the network log. */
  onRequest?: (detail: GrimixRequestDetail) => void;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

export class ApiClient {
  constructor(private readonly options: ApiClientOptions) {}

  private async post<T>(
    endpoint: ApiEndpoint,
    body: unknown,
    parse: (value: unknown) => T | null,
  ): Promise<T> {
    const doFetch = this.options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    const requestText = JSON.stringify(body);
    let status = 0;
    let responseText = '';
    try {
      let response: Response;
      try {
        response = await doFetch(endpointUrl(this.options.apiUrl, endpoint), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: requestText,
          credentials: 'omit',
          ...(this.options.signal ? { signal: this.options.signal } : {}),
        });
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') throw error;
        throw new ApiRequestError(0, 'network', 'The Grimix server could not be reached.');
      }
      status = response.status;
      responseText = await response.text();
      let json: unknown = null;
      try {
        json = responseText ? JSON.parse(responseText) : null;
      } catch {
        json = null;
      }
      if (!response.ok) {
        const apiError = parseApiError(json);
        throw new ApiRequestError(
          status,
          apiError?.code ?? (status === 429 ? 'rate_limited' : 'http_error'),
          apiError?.message ?? `HTTP ${status}`,
        );
      }
      const parsed = parse(json);
      if (!parsed) {
        throw new ApiRequestError(status, 'invalid_response', 'Unexpected response from server.');
      }
      return parsed;
    } finally {
      this.options.onRequest?.({
        endpoint,
        requestBytes: byteLength(requestText),
        responseBytes: byteLength(responseText),
        status,
      });
    }
  }

  /** `POST /challenge` (empty JSON body). */
  challenge(): Promise<ChallengeResponse> {
    return this.post('/challenge', {}, parseChallengeResponse);
  }

  /** `POST /complete`. */
  complete(request: CompleteRequest): Promise<CompleteResponse> {
    return this.post('/complete', request, parseCompleteResponse);
  }
}
