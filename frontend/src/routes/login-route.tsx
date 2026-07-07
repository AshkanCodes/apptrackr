import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";

export function LoginRoute() {
  const { login } = useAuth();

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-semibold">AppTrackr</h1>
      <p className="text-muted-foreground">Track every application, one board.</p>
      <Button onClick={login}>Sign in with Google</Button>
    </div>
  );
}
