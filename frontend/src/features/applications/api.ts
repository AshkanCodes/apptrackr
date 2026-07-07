import { apiFetch } from "@/lib/api-client";

import {
  applicationDetailSchema,
  applicationReadSchema,
  pageSchema,
  type ApplicationCreateInput,
  type ApplicationStatus,
  type ApplicationUpdateInput,
} from "./schemas";

const BASE = "/api/v1/applications";
const JSON_HEADERS = { "Content-Type": "application/json" };

// Strips blank optional fields rather than sending empty strings — the
// backend fields are `str | None`, and "" isn't the same as "not provided".
function omitEmpty<T extends Record<string, unknown>>(data: T): Partial<T> {
  const cleaned: Partial<T> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== "" && value !== undefined) {
      (cleaned as Record<string, unknown>)[key] = value;
    }
  }
  return cleaned;
}

const applicationPageSchema = pageSchema(applicationReadSchema);

export async function listApplications(limit = 100) {
  const json = await apiFetch(`${BASE}?limit=${limit}`);
  return applicationPageSchema.parse(json);
}

export async function getApplication(id: string) {
  const json = await apiFetch(`${BASE}/${id}`);
  return applicationDetailSchema.parse(json);
}

export async function createApplication(data: ApplicationCreateInput) {
  const json = await apiFetch(BASE, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(omitEmpty(data)),
  });
  return applicationReadSchema.parse(json);
}

export async function updateApplication(id: string, data: ApplicationUpdateInput) {
  const json = await apiFetch(`${BASE}/${id}`, {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify(omitEmpty(data)),
  });
  return applicationReadSchema.parse(json);
}

export async function updateApplicationStatus(id: string, status: ApplicationStatus) {
  const json = await apiFetch(`${BASE}/${id}/status`, {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify({ status }),
  });
  return applicationReadSchema.parse(json);
}

export async function deleteApplication(id: string): Promise<void> {
  await apiFetch(`${BASE}/${id}`, { method: "DELETE" });
}
