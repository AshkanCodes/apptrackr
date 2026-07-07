import { QueryClient } from "@tanstack/react-query";

import { ApiError } from "./api-client";

function shouldRetry(failureCount: number, error: unknown): boolean {
  // Client errors (4xx) won't resolve by retrying — a 403 stays a 403.
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 3;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: shouldRetry },
    mutations: { retry: false },
  },
});
