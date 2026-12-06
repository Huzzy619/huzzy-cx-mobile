import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { api, ApiError, unwrap } from '@/api';
import { idempotencyHeaders } from '@/api/idempotency';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { usePollInterval } from '@/lib/data-saver';
import { useSession } from '@/stores/session';

import type { PresenceStatus } from './model';

export type Presence = components['schemas']['PresenceRead'];
export type Offer = components['schemas']['OfferOut'];
export type ScreenPop = components['schemas']['ScreenPopOut'];
export type Thread = components['schemas']['DeskConversationOut'];
export type ThreadMessage = components['schemas']['DeskMessageOut'];
export type Template = components['schemas']['DeskTemplateOut'];
export type DispositionOption = components['schemas']['DispositionOut'];
export type Upload = components['schemas']['AttachmentUploadOut'];

const HEARTBEAT_MS = 20_000;

function useOrg() {
  return useSession((s) => s.principal?.organisationId ?? '');
}

const deskKey = (org: string, ...rest: string[]) => ['org', org, 'desk', ...rest] as const;

// --- Presence --------------------------------------------------------------------

/** 403 = no agent profile (owners, admins): the Desk explains instead of erroring. */
export function usePresence({ enabled = true }: { enabled?: boolean } = {}) {
  const org = useOrg();
  return useQuery({
    queryKey: deskKey(org, 'presence'),
    queryFn: async () => unwrap(await api.GET('/api/v1/{organisation_id}/agents/presence')),
    enabled: Boolean(org) && enabled,
    retry: (count, error) => !(error instanceof ApiError && error.status === 403) && count < 2,
  });
}

export function useSetPresence() {
  const org = useOrg();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (status: PresenceStatus) =>
      unwrap(await api.PUT('/api/v1/{organisation_id}/agents/presence', { body: { status } })),
    onMutate: async (status) => {
      const key = deskKey(org, 'presence');
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<Presence>(key);
      if (previous) client.setQueryData<Presence>(key, { ...previous, status });
      return { previous };
    },
    onError: (_error, _status, context) => {
      if (context?.previous) client.setQueryData(deskKey(org, 'presence'), context.previous);
    },
    onSuccess: (read) => client.setQueryData(deskKey(org, 'presence'), read),
  });
}

/**
 * Foreground heartbeat while not Offline. In the background the server keeps a phone with a
 * working push token routable for MOBILE_PRESENCE_TTL_SECONDS (30 min) after the last beat.
 */
export function useDeskHeartbeat(status: string | undefined) {
  const org = useOrg();
  const client = useQueryClient();
  useEffect(() => {
    if (!org || !status || status === 'offline') return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const beat = async () => {
      const { data } = await api.POST('/api/v1/{organisation_id}/agents/presence/heartbeat');
      if (data) client.setQueryData(deskKey(org, 'presence'), data);
    };
    const start = () => {
      if (timer) return;
      void beat();
      timer = setInterval(() => void beat(), HEARTBEAT_MS);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    if (AppState.currentState === 'active') start();
    const sub = AppState.addEventListener('change', (next) => (next === 'active' ? start() : stop()));
    return () => {
      stop();
      sub.remove();
    };
  }, [org, status, client]);
}

// --- Offers ----------------------------------------------------------------------

export function useOffers() {
  const org = useOrg();
  return useQuery({
    queryKey: qk.offers(org),
    queryFn: async () =>
      unwrap(await api.GET('/api/v1/{organisation_id}/workspace/offers', { params: { query: { page_size: 20 } } }))
        .items,
    enabled: Boolean(org),
    // Frames refresh it live; this is the fallback when the socket is down.
    refetchInterval: 15_000,
  });
}

/** Accepted here, so "accepted elsewhere" notices skip it. */
export const acceptedHere = new Set<string>();

export async function acceptOffer(assignmentId: string, variables: object = { assignmentId }) {
  acceptedHere.add(assignmentId);
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/workspace/offers/{assignment_id}/accept', {
      params: { path: { assignment_id: assignmentId } },
      headers: idempotencyHeaders(variables),
    }),
  );
}

export async function declineOffer(assignmentId: string, reason = '', variables: object = { assignmentId }) {
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/workspace/offers/{assignment_id}/reject', {
      params: { path: { assignment_id: assignmentId } },
      body: { reason },
      headers: idempotencyHeaders(variables),
    }),
  );
}

/** Optimistic: the card leaves at once and comes back if the server says no. */
export function useOfferDecision() {
  const org = useOrg();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { assignmentId: string; decision: 'accept' | 'decline' }) =>
      vars.decision === 'accept'
        ? { accepted: await acceptOffer(vars.assignmentId, vars) }
        : { declined: await declineOffer(vars.assignmentId, '', vars) },
    onMutate: async (vars) => {
      await client.cancelQueries({ queryKey: qk.offers(org) });
      const previous = client.getQueryData<Offer[]>(qk.offers(org));
      client.setQueryData<Offer[]>(qk.offers(org), (rows) => rows?.filter((o) => o.id !== vars.assignmentId));
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) client.setQueryData(qk.offers(org), context.previous);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: qk.offers(org) });
      void client.invalidateQueries({ queryKey: qk.interactions(org) });
    },
  });
}

export function useScreenPop(interactionId: string | null) {
  const org = useOrg();
  return useQuery({
    queryKey: deskKey(org, 'screen-pop', interactionId ?? ''),
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/workspace/interactions/{interaction_id}/screen-pop', {
          params: { path: { interaction_id: interactionId ?? '' } },
        }),
      ),
    enabled: Boolean(org && interactionId),
  });
}

// --- Thread ----------------------------------------------------------------------

/** Not persisted (root 'desk'): message text stays off the device. */
export const threadKey = (org: string, id: string) => deskKey(org, 'thread', id);

export function useThread(interactionId: string) {
  const org = useOrg();
  const refetchInterval = usePollInterval(20_000);
  return useQuery({
    queryKey: threadKey(org, interactionId),
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/interactions/{interaction_id}/conversation', {
          params: { path: { interaction_id: interactionId } },
        }),
      ),
    enabled: Boolean(org && interactionId),
    // Frames (interaction.updated) refresh it; poll gently in case the socket is down.
    refetchInterval,
  });
}

export type SendVars = {
  interactionId: string;
  body: string;
  templateName?: string | null;
  uploadId?: string | null;
  /** Local id for the optimistic bubble. */
  localId: string;
};

export async function sendMessage(vars: SendVars) {
  const headers = idempotencyHeaders(vars);
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/interactions/{interaction_id}/messages', {
      params: { path: { interaction_id: vars.interactionId } },
      body: {
        body: vars.body,
        template_name: vars.templateName ?? null,
        upload_id: vars.uploadId ?? null,
        // Same key in the body: the provider call is idempotent too (S21).
        idempotency_key: headers['Idempotency-Key'],
      },
      headers,
    }),
  );
}

export type LocalFile = { uri: string; name: string; mimeType: string };

/** Multipart upload; returns the upload id to send with the message. */
export async function uploadAttachment(interactionId: string, file: LocalFile): Promise<Upload> {
  const form = new FormData();
  // React Native's FormData takes a { uri, name, type } file descriptor.
  form.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/interactions/{interaction_id}/attachments', {
      params: { path: { interaction_id: interactionId } },
      body: form as never,
      bodySerializer: (body: unknown) => body as FormData,
    }),
  );
}

/** A 5-minute link for viewing one attachment; never cached. */
export async function attachmentUrl(interactionId: string, assetId: string) {
  return unwrap(
    await api.GET('/api/v1/{organisation_id}/interactions/{interaction_id}/attachments/{asset_id}', {
      params: { path: { interaction_id: interactionId, asset_id: assetId } },
    }),
  );
}

// --- Wrap-up and transfer ----------------------------------------------------------

export function useDispositions() {
  const org = useOrg();
  return useQuery({
    queryKey: deskKey(org, 'dispositions'),
    queryFn: async () => unwrap(await api.GET('/api/v1/{organisation_id}/workspace/dispositions')),
    enabled: Boolean(org),
    staleTime: 60 * 60_000,
  });
}

export async function wrapUp(vars: { interactionId: string; code: string; notes: string }) {
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/workspace/interactions/{interaction_id}/wrap-up', {
      params: { path: { interaction_id: vars.interactionId } },
      body: { code: vars.code, notes: vars.notes },
      headers: idempotencyHeaders(vars),
    }),
  );
}

export type QueueOption = { id: string; name: string };

/** Same source as web `loadQueues`: every centre's queues, named "Centre · Queue" when there are several. */
export function useQueues(enabled: boolean) {
  const org = useOrg();
  return useQuery({
    queryKey: deskKey(org, 'queues'),
    queryFn: async (): Promise<QueueOption[]> => {
      const centres = unwrap(
        await api.GET('/api/v1/{organisation_id}/contact-centres', { params: { query: { page_size: 50 } } }),
      ).items;
      const nested = await Promise.all(
        centres.map(async (centre) => {
          const { data } = await api.GET('/api/v1/{organisation_id}/contact-centres/{centre_id}/queues', {
            params: { path: { centre_id: centre.id }, query: { page_size: 100 } },
          });
          return (data?.items ?? []).map((q) => ({
            id: q.id,
            name: centres.length > 1 ? `${centre.name} · ${q.name}` : q.name,
          }));
        }),
      );
      return nested.flat();
    },
    enabled: Boolean(org && enabled),
    staleTime: 5 * 60_000,
  });
}

export async function transfer(vars: { interactionId: string; queueId: string; note: string }) {
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/interactions/{interaction_id}/transfer', {
      params: { path: { interaction_id: vars.interactionId } },
      body: { queue_id: vars.queueId, mode: vars.note.trim() ? 'warm' : 'cold', handover_note: vars.note.trim() },
      headers: idempotencyHeaders(vars),
    }),
  );
}

/** The AI summary, for the suggested outcome and notes draft (403/404 → none). */
export function useWrapUpSuggestion(interactionId: string) {
  const org = useOrg();
  return useQuery({
    queryKey: deskKey(org, 'suggestion', interactionId),
    queryFn: async () => {
      const { data, response } = await api.GET('/api/v1/{organisation_id}/interactions/{interaction_id}/summary', {
        params: { path: { interaction_id: interactionId } },
      });
      return response.ok && data ? data : null;
    },
    enabled: Boolean(org && interactionId),
    retry: false,
  });
}
