import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { useQueryClient } from "@tanstack/react-query";

import {
  ApiError,
  bootstrapSession,
  getCurrentUser,
  loginWithGoogle,
  logout as apiLogout,
} from "@/lib/api-client";
import type { CurrentUser } from "@/lib/api-client";
import { setSessionExpiredHandler } from "@/lib/auth";

type AuthState =
  | { status: "checking" }
  | { status: "authenticated"; user: CurrentUser }
  | { status: "anonymous" }
  | { status: "error" };

interface AuthContextValue {
  state: AuthState;
  login: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "checking" });
  const queryClient = useQueryClient();
  const hasBootstrapped = useRef(false);

  useEffect(() => {
    // apiFetch calls this — and only this — once a refresh-after-401 comes
    // back empty. That's the one place "session is dead" gets decided.
    setSessionExpiredHandler(() => {
      queryClient.clear();
      setState({ status: "anonymous" });
    });
    return () => setSessionExpiredHandler(null);
  }, [queryClient]);

  useEffect(() => {
    // The refresh token rotates and single-uses on every /auth/refresh call,
    // so calling bootstrapSession() twice (as React StrictMode's intentional
    // double-invoke of effects does in development) makes the second call
    // reuse an already-rotated-away cookie — which reuse detection then
    // treats as theft and revokes the session it just created. This guard
    // is the standard fix for "run exactly once" under StrictMode: the ref
    // survives the mount→unmount→remount cycle StrictMode performs, so the
    // real second invocation is suppressed instead of firing a second
    // network call.
    if (hasBootstrapped.current) return;
    hasBootstrapped.current = true;

    void (async () => {
      const hasSession = await bootstrapSession();
      if (!hasSession) {
        setState({ status: "anonymous" });
        return;
      }
      try {
        const user = await getCurrentUser();
        setState({ status: "authenticated", user });
      } catch (error) {
        // A confirmed-dead session (401 surviving a refresh retry) is
        // "anonymous" — apiFetch already fired notifySessionExpired for
        // this case, so this just reflects that in state. Anything else
        // (a transient 500, a network blip) is a real error, not a logout:
        // we don't actually know whether this user is signed in or not, so
        // showing the login page would be a lie as often as it's right.
        if (error instanceof ApiError && error.status === 401) {
          setState({ status: "anonymous" });
        } else {
          setState({ status: "error" });
        }
      }
    })();
  }, []);

  const logout = async () => {
    await apiLogout();
    queryClient.clear();
    setState({ status: "anonymous" });
  };

  return (
    <AuthContext.Provider value={{ state, login: loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
