import type { ReactNode } from "react";
import { Navigate } from "react-router";

import { useAuth } from "@/features/auth/auth-context";

import { FullPageSpinner } from "./full-page-spinner";
import { SessionErrorState } from "./session-error-state";

/** Shows a spinner while auth status is unresolved and only redirects once
 * it's definitively "anonymous" — otherwise a hard refresh would flash to
 * /login before the silent-refresh bootstrap has had a chance to resolve. */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { state } = useAuth();

  if (state.status === "checking") {
    return <FullPageSpinner />;
  }
  if (state.status === "error") {
    return <SessionErrorState />;
  }
  if (state.status === "anonymous") {
    return <Navigate to="/login" replace />;
  }
  return children;
}
