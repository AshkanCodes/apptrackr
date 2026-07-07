import { createBrowserRouter } from "react-router";

import { ProtectedRoute } from "@/components/protected-route";
import { PublicOnlyRoute } from "@/components/public-only-route";

import { ApplicationDetailRoute } from "./application-detail-route";
import { BoardRoute } from "./board-route";
import { LoginRoute } from "./login-route";
import { RootLayout } from "./root-layout";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <RootLayout />,
    children: [
      {
        index: true,
        element: (
          <ProtectedRoute>
            <BoardRoute />
          </ProtectedRoute>
        ),
      },
      {
        path: "applications/:id",
        element: (
          <ProtectedRoute>
            <ApplicationDetailRoute />
          </ProtectedRoute>
        ),
      },
      {
        path: "login",
        element: (
          <PublicOnlyRoute>
            <LoginRoute />
          </PublicOnlyRoute>
        ),
      },
    ],
  },
]);
