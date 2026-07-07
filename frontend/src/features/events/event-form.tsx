import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { ControlledField } from "@/components/controlled-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { useCreateEvent } from "./hooks";
import {
  MANUAL_EVENT_TYPE_LABELS,
  eventCreateDefaults,
  eventCreateFormSchema,
  manualEventTypeSchema,
  type EventCreateInput,
} from "./schemas";

export function EventForm({ applicationId }: { applicationId: string }) {
  const createEvent = useCreateEvent(applicationId);
  const form = useForm<EventCreateInput>({
    resolver: zodResolver(eventCreateFormSchema),
    defaultValues: eventCreateDefaults,
  });

  const onSubmit = form.handleSubmit((values) => {
    createEvent.mutate(values, {
      onSuccess: () => form.reset(eventCreateDefaults),
    });
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label>Event type</Label>
        <Controller
          control={form.control}
          name="event_type"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {manualEventTypeSchema.options.map((type) => (
                  <SelectItem key={type} value={type}>
                    {MANUAL_EVENT_TYPE_LABELS[type]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>
      <ControlledField control={form.control} name="note" label="Note (optional)" multiline />
      {createEvent.isError && (
        <p className="text-sm text-destructive">
          {createEvent.error instanceof Error ? createEvent.error.message : "Something went wrong."}
        </p>
      )}
      <Button
        type="button"
        onClick={onSubmit}
        size="sm"
        className="w-fit"
        disabled={createEvent.isPending}
      >
        {createEvent.isPending ? "Logging…" : "Log event"}
      </Button>
    </form>
  );
}
