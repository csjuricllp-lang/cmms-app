/**
 * Which websites may call this API from a browser.
 *
 * - CORS_ORIGINS (comma-separated) lists exact addresses; without it, the
 *   production Vercel site is used.
 * - Any localhost port is allowed for development.
 *
 * Vercel preview addresses (cmms-app-4l4d-<hash>-juric.vercel.app) are NOT
 * matched by pattern: anyone can name their own Vercel project to fit such a
 * pattern, and with cookie logins that would let their site act as a signed-in
 * user. To test a preview, add its exact address to CORS_ORIGINS on Render.
 */
const DEFAULT_ORIGINS = ['https://cmms-app-4l4d.vercel.app'];

const LOCALHOST = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export const allowedOrigins = (): string[] =>
  process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
    : DEFAULT_ORIGINS;

export const isAllowedOrigin = (origin?: string): boolean =>
  !origin ||
  allowedOrigins().includes(origin) ||
  DEFAULT_ORIGINS.includes(origin) ||
  LOCALHOST.test(origin);

/** For Nest/socket.io `cors.origin`: allow or quietly refuse (no 500). */
export const corsOrigin = (
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void,
) => callback(null, isAllowedOrigin(origin));
