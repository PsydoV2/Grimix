/**
 * REST API contract between widget, Grimix backend and website backend.
 * Server and widget validate against the same zod schemas.
 */
import { z } from 'zod';
import { CHALLENGE_IDS, type ChallengeId } from './challenges.js';

export const API_BASE_PATH = '/api';

export const challengeIdSchema = z.enum(CHALLENGE_IDS as [ChallengeId, ...ChallengeId[]]);

export const delegateSchema = z.enum(['GPU', 'CPU']);
export type Delegate = z.infer<typeof delegateSchema>;

// ---------- POST /api/challenge ----------

export const challengeResponseSchema = z.object({
  /** UUID v4 */
  challengeId: z.uuid(),
  /** 1 or 2 steps, always from the same model, never the same pose twice. */
  steps: z.array(challengeIdSchema).min(1).max(2),
  /** How long each pose must be held, in ms (default 1000). */
  holdMs: z.number().int().positive(),
  /** ISO 8601 */
  expiresAt: z.iso.datetime(),
});
export type ChallengeResponse = z.infer<typeof challengeResponseSchema>;

// ---------- POST /api/complete ----------

export const completedStepSchema = z.object({
  id: challengeIdSchema,
  /** How long the pose was held continuously, in ms. */
  heldMs: z.number().int().nonnegative().max(600_000),
  /** Milliseconds since the challenge was received by the client when the step was completed. */
  completedAtMs: z.number().int().nonnegative().max(600_000),
});
export type CompletedStep = z.infer<typeof completedStepSchema>;

export const clientStatsSchema = z.object({
  fps: z.number().nonnegative().max(1000),
  inferenceMs: z.number().nonnegative().max(60_000),
  delegate: delegateSchema,
});
export type ClientStats = z.infer<typeof clientStatsSchema>;

export const completeRequestSchema = z.object({
  challengeId: z.uuid(),
  steps: z.array(completedStepSchema).min(1).max(2),
  clientStats: clientStatsSchema.optional(),
});
export type CompleteRequest = z.infer<typeof completeRequestSchema>;

export const completeResponseSchema = z.object({
  token: z.string().min(1),
  expiresAt: z.iso.datetime(),
});
export type CompleteResponse = z.infer<typeof completeResponseSchema>;

// ---------- POST /api/verify (website backend, Bearer secret) ----------

export const verifyRequestSchema = z.object({
  token: z.string().min(1).max(512),
});
export type VerifyRequest = z.infer<typeof verifyRequestSchema>;

export const verifyFailureReasonSchema = z.enum(['invalid', 'expired', 'used']);
export type VerifyFailureReason = z.infer<typeof verifyFailureReasonSchema>;

export const verifyResponseSchema = z.discriminatedUnion('success', [
  z.object({
    success: z.literal(true),
    steps: z.array(challengeIdSchema),
    solvedAt: z.iso.datetime(),
  }),
  z.object({
    success: z.literal(false),
    reason: verifyFailureReasonSchema,
  }),
]);
export type VerifyResponse = z.infer<typeof verifyResponseSchema>;

// ---------- GET /health ----------

export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  uptimeS: z.number().nonnegative(),
  version: z.string(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

// ---------- Errors ----------

export const API_ERROR_CODES = [
  'bad_request',
  'not_found',
  'already_used',
  'expired',
  'step_mismatch',
  'hold_too_short',
  'too_fast',
  'unauthorized',
  'rate_limited',
  'internal',
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
