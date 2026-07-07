import { Outlet } from "react-router";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";

export function RootLayout() {
  const { state, logout } = useAuth();

  return (
    <div className="min-h-svh">
      {state.status === "authenticated" && (
        <header className="flex items-center justify-between border-b px-4 py-2">
          <span className="font-semibold">AppTrackr</span>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Avatar className="size-6">
                <AvatarFallback className="text-xs">
                  {state.user.email.slice(0, 1).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="text-sm text-muted-foreground">{state.user.email}</span>
            </div>
            <Button variant="outline" size="sm" onClick={() => void logout()}>
              Log out
            </Button>
          </div>
        </header>
      )}
      <Outlet />
    </div>
  );
}
