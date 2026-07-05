# CLAUDE.md — AppTrackr

> Project context for Claude Code. Read this and `docs/DESIGN.md` before doing anything.
> **`docs/DESIGN.md` is the source of truth.** This file is the working agreement + quick reference.

---

## What we're building

**AppTrackr** — a full-stack job application tracker with an AI ghosting risk assessment (estimates how likely an application is to go silent + suggests a next action), plus follow-up email drafting and analytics. It is a **portfolio project** whose purpose is to demonstrate full-stack + DevOps skills. The DevOps depth is intentional (see DESIGN.md §2).

---

## Working agreement (read this — it matters)

This is a **learning project**. The owner reviews and must understand every change. Do **not** vibe-code.

1. **Plan before you build.** Propose a plan and wait for approval before creating or editing files. (Use plan mode.)
2. **Small, reviewable steps.** One concern per change. Don't dump a whole phase in one diff.
3. **Follow `docs/DESIGN.md`.** If a request contradicts it, or the doc is ambiguous, **stop and ask** — don't silently diverge.
4. **Stay in the current phase.** Build the phases in DESIGN.md §17 in order. Don't jump ahead.
5. **No surprise dependencies.** Prefer the chosen stack below. If you need a new library, say why first.
6. **Explain non-obvious decisions** briefly in the commit body.
7. **Tests come with the code**, not after. Mock the Claude API in tests — never call it in CI.
8. **Never commit secrets.** Secrets live in `.env` (gitignored) locally.

---

## Tech stack (locked — see DESIGN.md §5)

- **Frontend:** React + TypeScript + Vite + Tailwind + shadcn/ui + TanStack Query + dnd-kit + React Hook Form + Zod
- **Backend:** FastAPI + Pydantic v2 + SQLAlchemy 2.0 (async) + Alembic + Authlib + **PyJWT** (not python-jose) + Anthropic SDK, managed with **uv**
- **Database:** PostgreSQL (Azure Database for PostgreSQL Flexible Server in cloud)
- **Infra:** Docker, Kubernetes/AKS, **Kustomize** (Helm only for kube-prometheus-stack), Terraform, GitHub Actions, Prometheus/Grafana

## Repo structure (monorepo — see DESIGN.md §11)

```
frontend/   React app
backend/    FastAPI app (app/api, app/core, app/db, app/models, app/schemas, app/services)
infra/      terraform/ + k8s/ (Kustomize base + overlays)
docs/       DESIGN.md (source of truth)
docker-compose.yml   local dev (postgres + api)
```

## Conventions

- **Python:** ruff (lint + format), mypy (types — hints everywhere), pytest (+ testcontainers for Postgres). Target ~80% coverage on services.
- **TypeScript:** ESLint + Prettier, strict `tsconfig`.
- **Commits:** Conventional Commits — `feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`.
- **Auth/data rules:** every DB query is scoped by `user_id` (ownership). **Never** store passwords (Google OIDC only). See DESIGN.md §8.
- **AI:** call it "AI risk assessment" in UI copy; "predictor" only in docs. Cache by `input_hash`; debounce the assess action. See DESIGN.md §9.

## Common commands

```bash
# Backend
cd backend && uv run uvicorn app.main:app --reload
cd backend && uv run pytest
cd backend && uv run ruff check . && uv run mypy .

# Frontend
cd frontend && npm run dev
cd frontend && npm test && npm run lint

# Local full stack
docker compose up
```

---

## Current status

**Phase 0 — Scaffold.** Next work: monorepo structure, tooling (ruff/mypy/eslint/prettier/pre-commit), `docker-compose.yml` (postgres + api), CI skeleton (lint + type-check, no tests yet), and a `/health/live` endpoint.

**Exit criteria (Phase 0):** `docker compose up` starts Postgres + API; `GET /health/live` returns `200`; CI runs linters/type-checks on PR. No features yet.

> **Keep this section updated as phases complete** (see DESIGN.md §17 for the full phase list and exit criteria).
