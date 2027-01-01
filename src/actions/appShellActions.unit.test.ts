// Spec: design/specs/auth.md
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {getAppShellAction} from './appShellActions';

const {getSessionClaims, ensureSynced} = vi.hoisted(() => ({
  getSessionClaims: vi.fn(),
  ensureSynced: vi.fn(),
}));
vi.mock('@/lib/auth/getSessionClaims', () => ({getSessionClaims}));
vi.mock('../services/syncService', () => ({ensureSynced}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('getAppShellAction', () => {
  it('auth:ST-1 sends no user when nobody is signed in', async () => {
    getSessionClaims.mockResolvedValue(null);
    expect(await getAppShellAction()).toEqual({user: null, activePlanId: null});
    expect(ensureSynced).not.toHaveBeenCalled();
  });

  it("auth:ST-3 sends the signed-in user's name and email", async () => {
    getSessionClaims.mockResolvedValue({
      sub: 'user-1',
      email: 'ada@example.com',
      user_metadata: {full_name: 'Ada Lovelace'},
    });
    ensureSynced.mockResolvedValue(null);
    expect((await getAppShellAction()).user).toEqual({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
    });
  });
});
