// Shared between features/applications and features/events so neither
// feature module has to import the other just to invalidate the other's
// cache entries (a status change touches both).
export const applicationKeys = {
  all: ["applications"] as const,
  list: () => [...applicationKeys.all, "list"] as const,
  detail: (id: string) => [...applicationKeys.all, "detail", id] as const,
};

export const eventKeys = {
  list: (applicationId: string) => ["events", "list", applicationId] as const,
};
