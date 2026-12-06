/** The app's API client lives with the auth wiring (lib/auth) because it needs the session. */
export { api, unwrap } from '@/lib/auth';
export { ApiError } from '@/api/errors';
