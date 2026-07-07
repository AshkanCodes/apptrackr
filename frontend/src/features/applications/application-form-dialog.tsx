import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { ControlledField } from "@/components/controlled-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toDateInputValue } from "@/lib/date-only";

import { useCreateApplication, useUpdateApplication } from "./hooks";
import {
  APPLICATION_STATUSES,
  STATUS_LABELS,
  applicationCreateDefaults,
  applicationCreateSchema,
  applicationUpdateSchema,
  type ApplicationCreateInput,
  type ApplicationRead,
  type ApplicationUpdateInput,
} from "./schemas";

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type Props =
  | (DialogProps & { mode: "create" })
  | (DialogProps & { mode: "edit"; application: ApplicationRead });

export function ApplicationFormDialog(props: Props) {
  if (props.mode === "edit") {
    return <EditApplicationForm {...props} />;
  }
  return <CreateApplicationForm {...props} />;
}

function CreateApplicationForm({ open, onOpenChange }: DialogProps) {
  const createApplication = useCreateApplication();
  const form = useForm<ApplicationCreateInput>({
    resolver: zodResolver(applicationCreateSchema),
    defaultValues: applicationCreateDefaults,
  });

  const onSubmit = form.handleSubmit((values) => {
    createApplication.mutate(values, {
      onSuccess: () => {
        form.reset(applicationCreateDefaults);
        onOpenChange(false);
      },
    });
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) form.reset(applicationCreateDefaults);
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add application</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            <ControlledField control={form.control} name="company" label="Company" />
            <ControlledField control={form.control} name="role_title" label="Role" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="status">Status</Label>
              <Controller
                control={form.control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {APPLICATION_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {STATUS_LABELS[status]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <ControlledField
              control={form.control}
              name="applied_at"
              label="Date applied"
              type="date"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <ControlledField
              control={form.control}
              name="source"
              label="Source"
              placeholder="referral, board, cold apply…"
            />
            <ControlledField control={form.control} name="location" label="Location" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <ControlledField control={form.control} name="job_url" label="Job URL" />
            <ControlledField control={form.control} name="salary_range" label="Salary range" />
          </div>
          <ControlledField control={form.control} name="notes" label="Notes" multiline />

          {createApplication.isError && (
            <p className="text-sm text-destructive">
              {createApplication.error instanceof Error
                ? createApplication.error.message
                : "Something went wrong."}
            </p>
          )}

          <DialogFooter>
            <Button type="button" onClick={onSubmit} disabled={createApplication.isPending}>
              {createApplication.isPending ? "Adding…" : "Add application"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditApplicationForm({
  open,
  onOpenChange,
  application,
}: DialogProps & { application: ApplicationRead }) {
  const updateApplication = useUpdateApplication(application.id);
  const form = useForm<ApplicationUpdateInput>({
    resolver: zodResolver(applicationUpdateSchema),
    defaultValues: {
      company: application.company,
      role_title: application.role_title,
      job_url: application.job_url ?? "",
      location: application.location ?? "",
      source: application.source ?? "",
      salary_range: application.salary_range ?? "",
      notes: application.notes ?? "",
      applied_at: toDateInputValue(application.applied_at),
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    updateApplication.mutate(values, {
      onSuccess: () => onOpenChange(false),
    });
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit application</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            <ControlledField control={form.control} name="company" label="Company" />
            <ControlledField control={form.control} name="role_title" label="Role" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <ControlledField control={form.control} name="source" label="Source" />
            <ControlledField control={form.control} name="location" label="Location" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <ControlledField control={form.control} name="job_url" label="Job URL" />
            <ControlledField control={form.control} name="salary_range" label="Salary range" />
          </div>
          <ControlledField
            control={form.control}
            name="applied_at"
            label="Date applied"
            type="date"
          />
          <ControlledField control={form.control} name="notes" label="Notes" multiline />

          {updateApplication.isError && (
            <p className="text-sm text-destructive">
              {updateApplication.error instanceof Error
                ? updateApplication.error.message
                : "Something went wrong."}
            </p>
          )}

          <DialogFooter>
            <Button type="button" onClick={onSubmit} disabled={updateApplication.isPending}>
              {updateApplication.isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
