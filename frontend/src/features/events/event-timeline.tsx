import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { STATUS_LABELS } from "@/features/applications/schemas";

import { useEvents } from "./hooks";
import { EVENT_TYPE_LABELS, type EventRead } from "./schemas";

function EventEntry({ event }: { event: EventRead }) {
  const timestamp = new Date(event.occurred_at).toLocaleString();

  if (event.event_type === "status_change") {
    const from = String(event.payload?.from ?? "?");
    const to = String(event.payload?.to ?? "?");
    return (
      <li className="flex flex-col gap-0.5 border-l-2 border-primary py-1 pl-3">
        <p className="text-sm">
          Status changed:{" "}
          <span className="font-medium">
            {STATUS_LABELS[from as keyof typeof STATUS_LABELS] ?? from} →{" "}
            {STATUS_LABELS[to as keyof typeof STATUS_LABELS] ?? to}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">{timestamp}</p>
      </li>
    );
  }

  const note = typeof event.payload?.note === "string" ? event.payload.note : null;

  return (
    <li className="flex flex-col gap-0.5 border-l-2 border-muted py-1 pl-3">
      <p className="text-sm font-medium">{EVENT_TYPE_LABELS[event.event_type]}</p>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      <p className="text-xs text-muted-foreground">{timestamp}</p>
    </li>
  );
}

export function EventTimeline({ applicationId }: { applicationId: string }) {
  const { data, isPending, isError, error, refetch } = useEvents(applicationId);

  if (isPending) {
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-3/4" />
      </div>
    );
  }

  if (isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Couldn't load the timeline</AlertTitle>
        <AlertDescription>{error instanceof Error ? error.message : "Unknown error"}</AlertDescription>
        <Button variant="outline" size="sm" className="mt-2 w-fit" onClick={() => refetch()}>
          Retry
        </Button>
      </Alert>
    );
  }

  if (data.length === 0) {
    return <p className="text-sm text-muted-foreground">No activity logged yet.</p>;
  }

  const sorted = [...data].sort(
    (a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime()
  );

  return (
    <ul className="flex flex-col gap-2">
      {sorted.map((event) => (
        <EventEntry key={event.id} event={event} />
      ))}
    </ul>
  );
}
