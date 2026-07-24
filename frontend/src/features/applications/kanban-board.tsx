import { useState } from "react";
import { DndContext, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { Plus } from "lucide-react";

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
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

import { ApplicationFormDialog } from "./application-form-dialog";
import { useApplications, useDeleteApplication, useUpdateApplicationStatus } from "./hooks";
import { KanbanColumn } from "./kanban-column";
import { APPLICATION_STATUSES, type ApplicationRead, type ApplicationStatus } from "./schemas";
import { needsAttention } from "./staleness";

export function KanbanBoard() {
  const { data, isPending, isError, error, refetch } = useApplications();
  const updateStatus = useUpdateApplicationStatus();
  const deleteApplication = useDeleteApplication();

  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ApplicationRead | null>(null);
  const [needsAttentionOnly, setNeedsAttentionOnly] = useState(false);

  const staleItems = data?.items.filter((item) => needsAttention(item)) ?? [];
  const visibleItems = needsAttentionOnly ? staleItems : data?.items ?? [];

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  function handleDragEnd(event: DragEndEvent) {
    const applicationId = String(event.active.id);
    const newStatus = event.over?.id as ApplicationStatus | undefined;
    if (!newStatus || !data) return;

    const card = data.items.find((item) => item.id === applicationId);
    if (!card || card.status === newStatus) return; // no-op: dropped back in the same column

    updateStatus.mutate({ id: applicationId, status: newStatus });
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Applications</h1>
          {data && data.total > data.items.length && (
            <p className="text-sm text-muted-foreground">
              Showing {data.items.length} of {data.total} applications
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {data && (
            <Button
              variant={needsAttentionOnly ? "default" : "outline"}
              aria-pressed={needsAttentionOnly}
              onClick={() => setNeedsAttentionOnly((prev) => !prev)}
            >
              Needs attention ({staleItems.length})
            </Button>
          )}
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            New application
          </Button>
        </div>
      </div>

      {isPending && (
        <div className="flex gap-3 overflow-x-auto">
          {APPLICATION_STATUSES.map((status) => (
            <Skeleton key={status} className="h-64 w-64 shrink-0 rounded-lg" />
          ))}
        </div>
      )}

      {isError && (
        <Alert variant="destructive">
          <AlertTitle>Couldn't load applications</AlertTitle>
          <AlertDescription>{error instanceof Error ? error.message : "Unknown error"}</AlertDescription>
          <Button variant="outline" size="sm" className="mt-2 w-fit" onClick={() => refetch()}>
            Retry
          </Button>
        </Alert>
      )}

      {data && data.items.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-16 text-center">
          <p className="text-muted-foreground">No applications yet.</p>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            Add your first application
          </Button>
        </div>
      )}

      {data && data.items.length > 0 && (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {APPLICATION_STATUSES.map((status) => (
              <KanbanColumn
                key={status}
                status={status}
                applications={visibleItems.filter((item) => item.status === status)}
                onRequestDelete={setDeleteTarget}
              />
            ))}
          </div>
        </DndContext>
      )}

      <ApplicationFormDialog mode="create" open={createOpen} onOpenChange={setCreateOpen} />

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete application?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {deleteTarget?.company} — {deleteTarget?.role_title} and
              its entire event timeline. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTarget) {
                  deleteApplication.mutate(deleteTarget.id);
                  setDeleteTarget(null);
                }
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
