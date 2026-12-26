import type { Profile } from '@rupeza/core';
import { create } from 'zustand';
import { getProvider } from '@/providers';
import { queryClient } from './queries';

/** Where the user is in setup. Always derived from the provider, so a restart resumes at the right step. */
export type Phase = 'loading' | 'signedOut' | 'needsDevice' | 'needsAccount' | 'ready';

interface Session {
  phase: Phase;
  profile: Profile | null;
  sync(): Promise<void>;
  setProfile(profile: Profile): void;
  signOut(): Promise<void>;
}

export const useSession = create<Session>((set) => ({
  phase: 'loading',
  profile: null,
  async sync() {
    const provider = getProvider();
    const profile = await provider.restore();
    if (!profile) return set({ phase: 'signedOut', profile: null });
    if (!(await provider.isDeviceBound())) return set({ phase: 'needsDevice', profile });
    // Opening the app offline must not look like having no account: let each screen report it.
    const accounts = await provider.listAccounts().catch(() => null);
    set({ phase: accounts?.length === 0 ? 'needsAccount' : 'ready', profile });
  },
  setProfile: (profile) => set({ profile }),
  async signOut() {
    await getProvider().signOut();
    queryClient.clear();
    set({ phase: 'signedOut', profile: null });
  },
}));
