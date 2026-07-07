import { useDroppable } from "@dnd-kit/core";

import { Badge } from "@/components/ui/badge";

import { ApplicationCard } from "./application-card";
import { STATUS_LABELS, type ApplicationRead, type ApplicationStatus } from "./schemas";

export function KanbanColumn({
  status,
  applications,
  onRequestDelete,
}: {
  status: ApplicationStatus;
  applications: ApplicationRead[];
  onRequestDelete: (application: ApplicationRead) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      className={`flex w-64 shrink-0 flex-col gap-2 rounded-lg border bg-muted/30 p-2 ${
        isOver ? "ring-2 ring-primary" : ""
      }`}
    >
      <div className="flex items-center justify-between px-1 pt-1">
        <h2 className="text-sm font-medium">{STATUS_LABELS[status]}</h2>
        <Badge variant="outline">{applications.length}</Badge>
      </div>
      <div className="flex min-h-16 flex-col gap-2">
        {applications.map((application) => (
          <ApplicationCard
            key={application.id}
            application={application}
            onRequestDelete={onRequestDelete}
          />
        ))}
      </div>
    </div>
  );
}
