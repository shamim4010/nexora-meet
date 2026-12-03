import { create } from "zustand";
import { api, setToken } from "./api";

export const useAuth = create((set) => ({
  user: null,
  ready: false,
  async bootstrap() {
    try {
      const { user } = await api("/api/auth/me");
      set({ user, ready: true });
      return user;
    } catch {
      set({ user: null, ready: true });
      return null;
    }
  },
  setSession(token, user) {
    setToken(token);
    set({ user, ready: true });
  },
  logout() {
    setToken(null);
    set({ user: null });
  },
}));
