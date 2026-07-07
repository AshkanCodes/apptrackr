import type { ReactNode } from "react";
import { Navigate } from "react-router";

import { useAuth } from "@/features/auth/auth-context";

import { FullPageSpinner } from "./full-page-spinner";
import { SessionErrorState } from "./session-error-state";

export function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { state } = useAuth();

  if (state.status === "checking") {
    return <FullPageSpinner />;
  }
  if (state.status === "error") {
    return <SessionErrorState />;
  }
  if (state.status === "authenticated") {
    return <Navigate to="/" replace />;
  }
  return children;
}
