import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Link, useNavigate } from "react-router";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { EventForm } from "@/features/events/event-form";
import { EventTimeline } from "@/features/events/event-timeline";
import { ApiError } from "@/lib/api-client";
import { formatDateOnly } from "@/lib/date-only";

import { ApplicationFormDialog } from "./application-form-dialog";
import { useApplication, useDeleteApplication } from "./hooks";
import { STATUS_LABELS } from "./schemas";

const NOT_FOUND_STATUSES = new Set([403, 404, 422]);

export function ApplicationDetailView({ id }: { id: string }) {
  const navigate = useNavigate();
  const { data, isPending, isError, error, refetch } = useApplication(id);
  const deleteApplication = useDeleteApplication();

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (isPending) {
    return (
      <div className="flex flex-col gap-3 p-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="mt-4 h-32 w-full" />
      </div>
    );
  }

  if (isError) {
    if (error instanceof ApiError && NOT_FOUND_STATUSES.has(error.status)) {
      return (
        <div className="flex flex-col items-center gap-3 p-16 text-center">
          <p className="text-muted-foreground">
            This application doesn't exist, or you don't have access to it.
          </p>
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link to="/">Back to board</Link>}
          />
        </div>
      );
    }
    return (
      <div className="p-6">
        <Alert variant="destructive">
          <AlertTitle>Couldn't load this application</AlertTitle>
          <AlertDescription>
            {error instanceof Error ? error.message : "Unknown error"}
          </AlertDescription>
          <Button variant="outline" size="sm" className="mt-2 w-fit" onClick={() => refetch()}>
            Retry
          </Button>
        </Alert>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="mb-2 w-fit px-0"
          nativeButton={false}
          render={<Link to="/">← Back to board</Link>}
        />
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-semibold">{data.company}</h1>
            <p className="text-muted-foreground">{data.role_title}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              Edit
            </Button>
            <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
              Delete
            </Button>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge>{STATUS_LABELS[data.status]}</Badge>
          {data.source && <Badge variant="secondary">{data.source}</Badge>}
          {data.location && <Badge variant="outline">{data.location}</Badge>}
          {data.job_url && (
            <a
              href={data.job_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
            >
              Job posting <ExternalLink className="size-3" />
            </a>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4 text-sm">
        <div>
          <p className="text-muted-foreground">Applied</p>
          <p>{formatDateOnly(data.applied_at)}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Last activity</p>
          <p>{new Date(data.last_activity_at).toLocaleDateString()}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Salary range</p>
          <p>{data.salary_range ?? "—"}</p>
        </div>
      </div>

      {data.notes && (
        <div>
          <p className="mb-1 text-sm font-medium">Notes</p>
          <p className="text-sm whitespace-pre-wrap text-muted-foreground">{data.notes}</p>
        </div>
      )}

      <Separator />

      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">Timeline</h2>
        <EventForm applicationId={id} />
        <EventTimeline applicationId={id} />
      </div>

      <ApplicationFormDialog
        mode="edit"
        application={data}
        open={editOpen}
        onOpenChange={setEditOpen}
      />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete application?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {data.company} — {data.role_title} and its entire event
              timeline. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                deleteApplication.mutate(id, { onSuccess: () => navigate("/") });
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
