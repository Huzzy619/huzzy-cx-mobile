import { api, unwrap } from '@/api';
import type { components } from '@/api/schema';

/** Typed calls for sign-in, MFA, organisations, recovery and invitations (MOB-SEC-20: endpoints unchanged). */
export type AuthTokens = components['schemas']['AuthTokensOut'];
export type OrganisationChoice = components['schemas']['OrganisationChoice'];
export type InvitationPreview = components['schemas']['InvitationPreview'];

export async function login(email: string, password: string): Promise<AuthTokens> {
  return unwrap(await api.POST('/api/v1/auth/login', { body: { email: email.trim(), password } }));
}

export async function verifyMfa(tempToken: string, method: string, code: string): Promise<AuthTokens> {
  return unwrap(await api.POST('/api/v1/auth/mfa/verify', { body: { temp_token: tempToken, method, code } }));
}

export async function sendMfaCode(tempToken: string, method: string) {
  return unwrap(await api.POST('/api/v1/auth/mfa/send', { body: { temp_token: tempToken, method } }));
}

export async function listOrganisations(): Promise<OrganisationChoice[]> {
  const page = unwrap(await api.GET('/api/v1/auth/organisations', { params: { query: { page_size: 100 } } }));
  return page.items;
}

export async function switchOrganisation(organisationId: string): Promise<AuthTokens> {
  return unwrap(await api.POST('/api/v1/auth/switch-organisation', { body: { organisation_id: organisationId } }));
}

export async function forgotPassword(email: string) {
  return unwrap(await api.POST('/api/v1/auth/password/forgot', { body: { email: email.trim() } }));
}

export async function resetPassword(input: { token?: string; email?: string; code?: string; newPassword: string }) {
  return unwrap(
    await api.POST('/api/v1/auth/password/reset', {
      body: {
        token: input.token ?? null,
        email: input.email ?? null,
        code: input.code ?? null,
        new_password: input.newPassword,
      },
    }),
  );
}

export async function previewInvitation(token: string): Promise<InvitationPreview> {
  return unwrap(await api.GET('/api/v1/auth/invitations/{token}', { params: { path: { token } } }));
}

export async function acceptInvitation(token: string, password: string, fullName?: string): Promise<AuthTokens> {
  return unwrap(
    await api.POST('/api/v1/auth/invitations/accept', { body: { token, password, full_name: fullName || null } }),
  );
}

/** Pulls `token` out of a pasted invite/reset link, or returns the input when it already is a token. */
export function tokenFromLink(input: string): string {
  const text = input.trim();
  const match = /[?&]token=([^&#\s]+)/.exec(text);
  return match ? decodeURIComponent(match[1]) : text;
}
