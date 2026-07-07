import { Button } from "@/components/ui/button";

export function SessionErrorState() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 text-center">
      <p className="text-muted-foreground">
        Something went wrong checking your session.
      </p>
      <Button onClick={() => window.location.reload()}>Reload</Button>
    </div>
  );
}
