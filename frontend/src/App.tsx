import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { bootstrapSession, getCurrentUser, loginWithGoogle, logout } from "@/lib/api-client";
import type { CurrentUser } from "@/lib/api-client";

function App() {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    void (async () => {
      const hasSession = await bootstrapSession();
      setUser(hasSession ? await getCurrentUser() : null);
      setCheckingSession(false);
    })();
  }, []);

  const handleLogout = async () => {
    await logout();
    setUser(null);
  };

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-semibold">AppTrackr</h1>
      {checkingSession ? (
        <p className="text-muted-foreground text-sm">Checking session…</p>
      ) : user ? (
        <div className="flex flex-col items-center gap-2">
          <p>Signed in as {user.email}</p>
          <Button onClick={handleLogout}>Log out</Button>
        </div>
      ) : (
        <Button onClick={loginWithGoogle}>Sign in with Google</Button>
      )}
    </div>
  );
}

export default App;
