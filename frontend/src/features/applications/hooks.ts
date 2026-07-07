import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { applicationKeys, eventKeys } from "@/lib/query-keys";

import {
  createApplication,
  deleteApplication,
  getApplication,
  listApplications,
  updateApplication,
  updateApplicationStatus,
} from "./api";
import type {
  ApplicationCreateInput,
  ApplicationRead,
  ApplicationStatus,
  ApplicationUpdateInput,
} from "./schemas";

type ApplicationListResult = Awaited<ReturnType<typeof listApplications>>;

export function useApplications() {
  return useQuery({
    queryKey: applicationKeys.list(),
    queryFn: () => listApplications(),
  });
}

export function useApplication(id: string) {
  return useQuery({
    queryKey: applicationKeys.detail(id),
    queryFn: () => getApplication(id),
    enabled: id.length > 0,
  });
}

export function useCreateApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: ApplicationCreateInput) => createApplication(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: applicationKeys.all });
    },
  });
}

export function useUpdateApplication(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: ApplicationUpdateInput) => updateApplication(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: applicationKeys.all });
    },
  });
}

interface StatusMutationVars {
  id: string;
  status: ApplicationStatus;
}

interface StatusMutationContext {
  previousList: ApplicationListResult | undefined;
}

export function useUpdateApplicationStatus() {
  const queryClient = useQueryClient();

  return useMutation<ApplicationRead, unknown, StatusMutationVars, StatusMutationContext>({
    mutationFn: ({ id, status }) => updateApplicationStatus(id, status),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: applicationKeys.all });

      const previousList = queryClient.getQueryData<ApplicationListResult>(
        applicationKeys.list()
      );
      queryClient.setQueryData<ApplicationListResult>(applicationKeys.list(), (old) =>
        old
          ? { ...old, items: old.items.map((app) => (app.id === id ? { ...app, status } : app)) }
          : old
      );

      return { previousList };
    },
    onError: (_error, _vars, context) => {
      if (context?.previousList) {
        queryClient.setQueryData(applicationKeys.list(), context.previousList);
      }
    },
    onSettled: (_data, _error, variables) => {
      // A status change also creates a server-side status_change event, so
      // both the applications prefix (list + this detail) and this
      // application's event timeline need to be treated as stale.
      queryClient.invalidateQueries({ queryKey: applicationKeys.all });
      queryClient.invalidateQueries({ queryKey: eventKeys.list(variables.id) });
    },
  });
}

export function useDeleteApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteApplication(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: applicationKeys.all });
    },
  });
}
