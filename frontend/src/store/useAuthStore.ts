import { create } from 'zustand';
import { api, registerSessionExpiredHandler } from '../lib/api';
import type { AuthSessionResponse, UserProfile } from '../types/api';

interface AuthState {
  user: UserProfile | null;
  initialized: boolean;
  bootstrapSession: () => Promise<void>;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    phoneWhatsapp: string;
    address?: string;
    commune?: string;
  }) => Promise<UserProfile>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()((set, get) => {
  registerSessionExpiredHandler(() => {
    set({ user: null, initialized: true });
  });

  return {
    user: null,
    initialized: false,

    bootstrapSession: async () => {
      if (get().initialized) return;
      try {
        const { data } = await api.get<UserProfile>('/auth/me');
        set({ user: data, initialized: true });
      } catch {
        set({ user: null, initialized: true });
      }
    },

    login: async (email, password) => {
      const { data } = await api.post<AuthSessionResponse>('/auth/login', { email, password });
      set({ user: data.user, initialized: true });
      return data.user;
    },

    register: async (payload) => {
      const { data } = await api.post<AuthSessionResponse>('/auth/register', payload);
      set({ user: data.user, initialized: true });
      return data.user;
    },

    refreshProfile: async () => {
      try {
        const { data } = await api.get<UserProfile>('/auth/me');
        set({ user: data, initialized: true });
      } catch {
        set({ user: null, initialized: true });
      }
    },

    logout: async () => {
      try {
        await api.post('/auth/logout');
      } catch {
        // Ignore network errors when clearing session
      } finally {
        set({ user: null, initialized: true });
      }
    },
  };
});
