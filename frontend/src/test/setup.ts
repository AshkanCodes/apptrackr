import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";

import { server } from "./msw/server";

// RTL's auto-cleanup normally hooks itself into a global `afterEach` — since
// `globals: false` (vite.config.ts) keeps test globals out of scope
// everywhere else, it has to be wired up explicitly here instead.
afterEach(() => cleanup());

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
