import { Controller } from "react-hook-form";
import type { Control, FieldValues, Path } from "react-hook-form";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

// react-hook-form's uncontrolled `register()` reads the field's current
// value from the DOM ref at submit time. Base UI's Input/Textarea
// primitives don't reliably forward that ref, which silently broke
// validation (typed values were visible on screen but treated as empty on
// submit). Controller sidesteps this entirely by wiring value/onChange
// explicitly, so it's used for every field, not just the Select.
export function ControlledField<TFieldValues extends FieldValues>({
  control,
  name,
  label,
  type = "text",
  multiline = false,
  placeholder,
}: {
  control: Control<TFieldValues>;
  name: Path<TFieldValues>;
  label: string;
  type?: string;
  multiline?: boolean;
  placeholder?: string;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={name}>{label}</Label>
          {multiline ? (
            <Textarea id={name} placeholder={placeholder} {...field} value={field.value ?? ""} />
          ) : (
            <Input
              id={name}
              type={type}
              placeholder={placeholder}
              {...field}
              value={field.value ?? ""}
            />
          )}
          {fieldState.error && (
            <p className="text-xs text-destructive">{fieldState.error.message}</p>
          )}
        </div>
      )}
    />
  );
}
