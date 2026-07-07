import { z } from "zod";

export const applicationStatusSchema = z.enum([
  "wishlist",
  "applied",
  "screening",
  "interview",
  "offer",
  "rejected",
  "ghosted",
]);
export type ApplicationStatus = z.infer<typeof applicationStatusSchema>;

export const APPLICATION_STATUSES = applicationStatusSchema.options;

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  wishlist: "Wishlist",
  applied: "Applied",
  screening: "Screening",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  ghosted: "Ghosted",
};

// Mirrors ApplicationRead (backend app/schemas/application.py). Optional
// backend fields are nullable, not absent — Pydantic always serializes the
// key with an explicit `null`, so `.nullable()` is correct here, not
// `.optional()`.
export const applicationReadSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  company: z.string(),
  role_title: z.string(),
  job_url: z.string().nullable(),
  location: z.string().nullable(),
  source: z.string().nullable(),
  salary_range: z.string().nullable(),
  notes: z.string().nullable(),
  status: applicationStatusSchema,
  applied_at: z.string().nullable(),
  last_activity_at: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type ApplicationRead = z.infer<typeof applicationReadSchema>;

// Mirrors ApplicationDetail. `latest_prediction`'s real shape
// (GhostingPredictionRead) arrives with Phase 4 — nothing here renders it
// yet, so it's deliberately left unvalidated beyond "present or null" rather
// than duplicating a shape we don't consume.
export const applicationDetailSchema = applicationReadSchema.extend({
  event_count: z.number(),
  latest_prediction: z.unknown().nullable(),
});
export type ApplicationDetail = z.infer<typeof applicationDetailSchema>;

export function pageSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    items: z.array(itemSchema),
    total: z.number(),
    limit: z.number(),
    offset: z.number(),
  });
}

// Mirrors ApplicationCreate: company/role_title required, status defaults to
// "applied", everything else optional free text.
export const applicationCreateSchema = z.object({
  company: z.string().min(1, "Company is required"),
  role_title: z.string().min(1, "Role is required"),
  job_url: z.string().optional(),
  location: z.string().optional(),
  source: z.string().optional(),
  salary_range: z.string().optional(),
  notes: z.string().optional(),
  status: applicationStatusSchema,
  applied_at: z.string().optional(),
});
export type ApplicationCreateInput = z.infer<typeof applicationCreateSchema>;

export const applicationCreateDefaults: ApplicationCreateInput = {
  company: "",
  role_title: "",
  job_url: "",
  location: "",
  source: "",
  salary_range: "",
  notes: "",
  status: "applied",
  applied_at: "",
};

// Mirrors ApplicationUpdate — deliberately has no `status` field. Phase 1
// excluded status from the general PATCH so that a status_change event can
// never be bypassed; the edit form must respect the same boundary.
export const applicationUpdateSchema = applicationCreateSchema.omit({ status: true });
export type ApplicationUpdateInput = z.infer<typeof applicationUpdateSchema>;
