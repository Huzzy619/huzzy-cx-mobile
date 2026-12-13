import { runBackgroundAction } from '../actions';
import { parsePushData } from '../model';

const mockPost = jest.fn(async (_path: string, _init: unknown) => ({ error: undefined, response: { status: 200 } }));
jest.mock('@/lib/auth', () => ({
  api: { POST: (path: string, init: unknown) => mockPost(path, init) },
  ensureBackgroundSession: jest.fn(async () => true),
}));
jest.mock('@/api/idempotency', () => ({ idempotencyHeaders: () => ({}) }));

const data = parsePushData({ v: '1', type: 'offer.created', org: 'o1', inbox_id: 'n1', id_assignment_id: 'a1' })!;

beforeEach(() => mockPost.mockClear());

it.each([
  ['acknowledge', '/api/v1/{organisation_id}/notifications/{item_id}/read'],
  ['decline', '/api/v1/{organisation_id}/workspace/offers/{assignment_id}/reject'],
])('%s calls its endpoint without opening the app', async (actionId, path) => {
  await expect(runBackgroundAction(data, actionId)).resolves.toBe(true);
  expect(mockPost).toHaveBeenCalledWith(path, expect.anything());
});

it('leaves other buttons to open the app', () => {
  expect(runBackgroundAction(data, 'accept')).toBeNull();
  expect(mockPost).not.toHaveBeenCalled();
});
