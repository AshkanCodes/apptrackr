import type { ReactNode } from "react";
import { Navigate } from "react-router";

import { useAuth } from "@/features/auth/auth-context";

import { FullPageSpinner } from "./full-page-spinner";

export function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { state } = useAuth();

  if (state.status === "checking") {
    return <FullPageSpinner />;
  }
  if (state.status === "authenticated") {
    return <Navigate to="/" replace />;
  }
  return children;
}
