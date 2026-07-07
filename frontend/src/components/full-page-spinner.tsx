export function FullPageSpinner() {
  return (
    <div className="flex min-h-svh items-center justify-center">
      <div
        role="status"
        aria-label="Loading"
        className="border-muted-foreground/30 border-t-foreground size-8 animate-spin rounded-full border-4"
      />
    </div>
  );
}
