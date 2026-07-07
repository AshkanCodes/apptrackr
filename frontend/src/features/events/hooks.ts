import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { applicationKeys, eventKeys } from "@/lib/query-keys";

import { createEvent, listEvents } from "./api";
import type { EventCreateInput } from "./schemas";

export function useEvents(applicationId: string) {
  return useQuery({
    queryKey: eventKeys.list(applicationId),
    queryFn: () => listEvents(applicationId),
    enabled: applicationId.length > 0,
  });
}

export function useCreateEvent(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: EventCreateInput) => createEvent(applicationId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: eventKeys.list(applicationId) });
      // Logging an event also touches last_activity_at server-side.
      queryClient.invalidateQueries({ queryKey: applicationKeys.detail(applicationId) });
      queryClient.invalidateQueries({ queryKey: applicationKeys.list() });
    },
  });
}
