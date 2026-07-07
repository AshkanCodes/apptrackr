import { z } from "zod";

import { apiFetch } from "@/lib/api-client";

import { eventReadSchema, type EventCreateInput } from "./schemas";

function eventsPath(applicationId: string): string {
  return `/api/v1/applications/${applicationId}/events`;
}

const eventListSchema = z.array(eventReadSchema);

export async function listEvents(applicationId: string) {
  const json = await apiFetch(eventsPath(applicationId));
  return eventListSchema.parse(json);
}

export async function createEvent(applicationId: string, data: EventCreateInput) {
  const payload = data.note ? { note: data.note } : null;
  const json = await apiFetch(eventsPath(applicationId), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: data.event_type, payload }),
  });
  return eventReadSchema.parse(json);
}
