# AppTrackr — Software Design Document

| | |
|---|---|
| **Project** | AppTrackr — Job Application Tracker with AI Ghosting Predictor |
| **Author** | Ashkan |
| **Status** | `v1.0` — **FINAL**. Reviewed by Cursor, reconciled, approved for build. |
| **Last updated** | 2026-07-03 |
| **Reviewers** | Cursor (technical consultant), Claude (author/pair) |

**Revision history**

| Version | Date | Notes |
|---|---|---|
| v0.1 | 2026-07-03 | Initial design |
| v0.2 | 2026-07-03 | Incorporated Cursor's design review; all §19 open questions resolved. See §21 changelog. |
| v1.0 | 2026-07-03 | Finalized — no open questions remain. Approved to build with Claude Code. |

---

## 0. About this document (read me first)

**What we're building.** AppTrackr is a full-stack web app that helps a job seeker track every application they've submitted through a Kanban board, log each interaction (emails, interviews, status changes), and — the headline feature — get an **AI ghosting risk assessment** that estimates how likely a given application is to go silent and suggests a next action. It also generates follow-up email drafts and shows analytics (funnel, response rate, ghost rate). The app is built with a React/TypeScript frontend, a FastAPI (Python) backend, PostgreSQL, and the Anthropic Claude API for the AI features. It deploys to Azure, with a full DevOps pipeline (Docker, Kubernetes, Terraform, GitHub Actions, Prometheus/Grafana).

**Why this project exists.** This is a portfolio project. Its explicit purpose is to demonstrate hireable, in-demand skills for IT/DevOps/software-engineering roles — so the DevOps and deployment layer is deliberately more thorough than a simple CRUD app would need. That "over-engineering" is intentional and is a design goal, not an accident. See §2 (Goals) and §12 (Deployment).

**What this document is for.** This is the authoritative design spec and single source of truth. It defines scope, architecture, tech choices, data model, APIs, deployment, and a phased build plan **before** implementation begins.

**Review status.** Cursor has reviewed v0.1 as a senior engineer. Its feedback is incorporated throughout v0.2; the open questions in the old §19 are now **resolved decisions** (§19), and §21 logs what changed.

---

## 1. Overview & problem statement

Job seekers apply to dozens or hundreds of roles and lose track of where each one stands. Spreadsheets are manual and give no insight. The two real pain points:

1. **Tracking** — what did I apply to, what stage is it in, when did I last hear back, what should I do next?
2. **Uncertainty** — most applications go silent ("ghosting") with no signal. Knowing *which* ones are likely dead lets the seeker stop waiting and redirect effort, and knowing which are worth a nudge lets them follow up at the right time.

AppTrackr solves (1) with a Kanban tracker + interaction timeline, and (2) with an LLM-based ghosting risk assessment + suggested action + generated follow-up email.

---

## 2. Goals & non-goals

### Product goals
- Track applications through a pipeline (Kanban board) with full CRUD.
- Log a timeline of events per application (applied, email sent/received, interview, status change, note).
- Produce an explainable ghosting risk score and suggested next action per application (AI).
- Generate a follow-up email draft (AI).
- Show analytics: pipeline funnel, response rate, average time-to-first-response, ghost rate.
- Google sign-in; each user sees only their own data.

### Engineering goals (this is a portfolio piece — these matter as much as the product)
- Demonstrate a **modern full-stack** app (React + TS + FastAPI + Postgres).
- Demonstrate **containerization** (Docker, multi-stage builds).
- Demonstrate **Kubernetes** (deploy to AKS).
- Demonstrate **Infrastructure as Code** (Terraform).
- Demonstrate **CI/CD** (GitHub Actions: lint, type-check, test, build, deploy).
- Demonstrate **observability** (Prometheus + Grafana).
- Demonstrate **DevSecOps touches** (dependency + image scanning, secret management).
- Demonstrate **testing discipline** (unit + integration, green CI badges).
- Ship a **live, clickable demo** and a **short demo video**.
- Keep total out-of-pocket cost at **$0** (see §18).

### Non-goals (explicitly out of scope for v1)
- Multi-tenant orgs / team accounts (single-user data ownership only).
- Native mobile apps (responsive web only).
- Email *sending* on the user's behalf (we *draft* emails; we do not send them in v1).
- Browser-extension auto-scraping of job boards.
- A *trained* ML model for ghosting (v1 uses an LLM heuristic; a trained model is future work — see §9.4).
- Payments / billing.
- Real-time collaboration / websockets.
- Email/password authentication (Google OIDC only — see §8).

---

## 3. Users & core user stories

Primary user: an individual job seeker (i.e., the author is the first user).

- As a user, I can sign in with Google so I don't manage a password.
- As a user, I can add an application (company, role, link, source, date applied, status).
- As a user, I can drag an application between pipeline columns to change its status.
- As a user, I can open an application and see/add a timeline of events.
- As a user, I can request a ghosting risk assessment and see a risk score, reasoning, and a suggested action.
- As a user, I can click "Draft follow-up" and get an editable email draft.
- As a user, I can view a dashboard of my funnel, response rate, and ghost rate.
- As a user, I can edit and delete applications.

---

## 4. High-level architecture

```mermaid
flowchart TB
    subgraph Client["Browser (React + TS SPA)"]
        UI[Kanban board · Timeline · Dashboard]
    end

    subgraph Edge["Azure Static Web Apps"]
        Static[Static frontend assets + CDN + /api proxy]
    end

    subgraph Backend["FastAPI (Python) — containerized"]
        API[REST API /api/v1]
        Auth[OIDC / JWT auth]
        Ghost[Ghosting service]
        Followup[Follow-up service]
        Analytics[Analytics service]
    end

    subgraph Data["Azure Database for PostgreSQL"]
        DB[(Postgres)]
    end

    subgraph External["External services"]
        Google[Google OIDC provider]
        Claude[Anthropic Claude API]
    end

    UI -->|HTTPS JSON| Static
    Static -->|/api/* proxy| API
    API --> Auth
    Auth <-->|OAuth2 / OIDC| Google
    API --> DB
    Ghost -->|prompt| Claude
    Followup -->|prompt| Claude
    Analytics --> DB
```

> **Note (v0.2):** the SPA and API are served under **one origin** — Static Web Apps proxies `/api/*` to the backend. This keeps auth same-origin and simplifies cookies/CORS (see §8, §12).

**Request flow (ghosting assessment), simplified:**

```mermaid
sequenceDiagram
    participant U as User (SPA)
    participant A as FastAPI
    participant DB as Postgres
    participant C as Claude API

    U->>A: POST /applications/{id}/predict-ghosting (JWT)
    A->>A: Verify JWT, resolve user_id
    A->>DB: Load application + event timeline (scoped to user_id)
    A->>A: Compute input_hash; if unchanged + recent, return cached prediction
    A->>A: Build structured feature summary + prompt
    A->>C: Messages request (JSON-only system prompt)
    C-->>A: {risk_score, risk_level, reasoning, suggested_action}
    A->>A: Validate JSON with Pydantic
    A->>DB: Insert ghosting_prediction row (with input_hash)
    A-->>U: Prediction payload
```

---

## 5. Tech stack (with rationale)

### Frontend
| Choice | Purpose | Why |
|---|---|---|
| React + TypeScript | UI | Industry standard; type safety; matches most job postings |
| Vite | Build tool | Fast dev server + build |
| Tailwind CSS | Styling | Utility-first, fast, consistent |
| shadcn/ui | Component primitives | Accessible, unstyled-but-pretty components; not a heavy dependency |
| TanStack Query | Server state / data fetching | Caching, retries, loading/error states out of the box |
| dnd-kit | Kanban drag-and-drop | Modern, accessible DnD |
| React Router | Routing | Standard SPA routing |
| React Hook Form + Zod | Forms + validation | Type-safe forms; Zod schema mirrors backend |
| Recharts | Charts | Simple dashboard charts |

### Backend
| Choice | Purpose | Why |
|---|---|---|
| FastAPI (Python) | REST API | Async, fast, auto OpenAPI docs; author knows it |
| Pydantic v2 | Validation / schemas | Request/response models, LLM output validation |
| SQLAlchemy 2.0 (async) | ORM | Mature, async support |
| Alembic | DB migrations | Versioned schema changes; run in CD before deploy |
| Authlib | OAuth2 / OIDC client | Vetted library — handles PKCE + ID-token verification; do **not** hand-roll auth |
| **PyJWT** | Our session JWT issue/verify | **Single JWT library** (python-jose dropped in v0.2) |
| Anthropic Python SDK | Claude API | AI features |
| uv | Dependency + venv manager | Fast, modern, reproducible |
| slowapi | Rate limiting | Protect Claude + auth endpoints (wired in Phase 4) |
| structlog | Structured logging | JSON logs, correlation IDs |
| prometheus-fastapi-instrumentator | Metrics | Exposes `/metrics` for Prometheus |

### Data
| Choice | Purpose | Why |
|---|---|---|
| PostgreSQL | Primary datastore | Relational fit; SQL is non-negotiable on résumés |
| Azure Database for PostgreSQL (Flexible Server) | Managed Postgres | Keeps the stack on Azure (coherent story); free tier for the demo (verify in-region at build time) |

### AI
| Choice | Purpose | Why |
|---|---|---|
| Anthropic Claude API | Ghosting score + follow-up drafts | Strong reasoning; explainable output; no training data needed |
| Haiku-class model | Ghosting scoring | Cheap + fast for frequent scoring |
| Sonnet-class model | Follow-up email generation | Higher quality for user-facing prose |

### DevOps / Infra
| Choice | Purpose | Why |
|---|---|---|
| Docker (multi-stage) | Containerization | Table-stakes DevOps skill |
| Azure Container Registry (ACR) | Image registry | Native Azure registry |
| Kubernetes / AKS (Free tier) | Orchestration showcase | #1 in-demand orchestration skill; AKS control plane is free |
| **Kustomize** | App K8s manifests | base/ + overlays/; native `kubectl -k`; fewer concepts than Helm for a solo dev |
| **Helm** | Install kube-prometheus-stack | Monitoring stack only (Phase 9) — gives exposure to both tools |
| NGINX Ingress Controller | K8s ingress | Standard ingress |
| Terraform | Infrastructure as Code | Dominant IaC tool; remote state in Azure Storage from Phase 7 |
| GitHub Actions | CI/CD | Author knows it; fastest-growing CI/CD tool |
| Prometheus + Grafana | Observability | Standard modern observability stack (Target B) |
| Azure Application Insights | Observability | Lightweight monitoring for Target A |
| Trivy | Image/dependency scanning | DevSecOps touch |
| Azure Key Vault (CSI driver in K8s) | Secret management | Secrets out of the repo; Azure-native |

### Local dev
| Choice | Purpose |
|---|---|
| docker-compose | One-command local stack (api + postgres); frontend on Vite dev server |
| ruff + mypy | Python lint/format + type-check |
| ESLint + Prettier | Frontend lint/format |
| pre-commit | Run linters/format on commit |
| testcontainers | Ephemeral Postgres for backend tests |

---

## 6. Data model

```mermaid
erDiagram
    USERS ||--o{ APPLICATIONS : owns
    USERS ||--o{ REFRESH_TOKENS : has
    APPLICATIONS ||--o{ APPLICATION_EVENTS : has
    APPLICATIONS ||--o{ GHOSTING_PREDICTIONS : has
    APPLICATIONS ||--o{ FOLLOWUP_DRAFTS : has

    USERS {
        uuid id PK
        string email UK
        string name
        string avatar_url
        string google_sub UK
        timestamptz created_at
        timestamptz updated_at
    }
    REFRESH_TOKENS {
        uuid id PK
        uuid user_id FK
        string token_hash
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz created_at
    }
    APPLICATIONS {
        uuid id PK
        uuid user_id FK
        string company
        string role_title
        string job_url
        string location
        string source
        string salary_range
        enum status
        timestamptz applied_at
        timestamptz last_activity_at
        text notes
        timestamptz created_at
        timestamptz updated_at
    }
    APPLICATION_EVENTS {
        uuid id PK
        uuid application_id FK
        enum event_type
        jsonb payload
        timestamptz occurred_at
        timestamptz created_at
    }
    GHOSTING_PREDICTIONS {
        uuid id PK
        uuid application_id FK
        int risk_score
        enum risk_level
        text reasoning
        text suggested_action
        string input_hash
        string model
        timestamptz created_at
    }
    FOLLOWUP_DRAFTS {
        uuid id PK
        uuid application_id FK
        text generated_body
        string tone
        string model
        timestamptz created_at
    }
```

**Enums**
- `application.status`: `wishlist | applied | screening | interview | offer | rejected | ghosted`
- `application_event.event_type`: `applied | email_sent | email_received | interview_scheduled | status_change | note`
- `ghosting_prediction.risk_level`: `low | medium | high`

**Key indexes**
- `applications (user_id, status)` — Kanban board queries.
- `applications (user_id, last_activity_at)` — staleness / analytics.
- `application_events (application_id, occurred_at)` — timeline + feature building.
- `ghosting_predictions (application_id, created_at desc)` — latest prediction.
- `refresh_tokens (user_id)`, unique on `token_hash`.

**Business-logic rules (v0.2 — make explicit in implementation)**
- **`last_activity_at` is maintained by a single service method**, invoked on: application PATCH, event POST, status change, and any inbound event. Not duplicated per router.
- **`PATCH /applications/{id}/status` auto-inserts a `status_change` event** and updates `last_activity_at`.
- **Authorization at the data layer:** every query is scoped by `user_id`; a user can only read/write rows they own. No cross-user access path.
- **Delete semantics:** hard delete with `ON DELETE CASCADE` — acceptable for a single-user v1.

---

## 7. API design

REST, versioned under `/api/v1`. JSON in/out. All non-auth routes require a valid JWT.

### Auth
| Method | Path | Purpose |
|---|---|---|
| GET | `/auth/google/login` | Redirect to Google (OIDC authorization code + PKCE via Authlib) |
| GET | `/auth/google/callback` | Exchange code, verify ID token, upsert user, set refresh cookie, redirect to app |
| POST | `/auth/refresh` | Rotate refresh token → new in-memory access token (CSRF-protected) |
| POST | `/auth/logout` | Revoke refresh token + clear cookie |
| GET | `/auth/me` | Current user profile |

### Applications
| Method | Path | Purpose |
|---|---|---|
| GET | `/applications` | List (filters: status, source, search; pagination) |
| POST | `/applications` | Create |
| GET | `/applications/{id}` | Detail (+ latest prediction, event count) |
| PATCH | `/applications/{id}` | Update fields |
| PATCH | `/applications/{id}/status` | Move on Kanban → **auto-logs `status_change` event**, updates `last_activity_at` |
| DELETE | `/applications/{id}` | Delete (cascade) |

### Events
| Method | Path | Purpose |
|---|---|---|
| GET | `/applications/{id}/events` | Timeline |
| POST | `/applications/{id}/events` | Add event → updates `last_activity_at` |

### AI
| Method | Path | Purpose |
|---|---|---|
| POST | `/applications/{id}/predict-ghosting` | Run Claude → store + return assessment (input_hash cache + debounce) |
| GET | `/applications/{id}/predictions` | Prediction history *(deferrable — see §17 cut order)* |
| POST | `/applications/{id}/follow-up` | Generate follow-up email draft |

### Analytics
| Method | Path | Purpose |
|---|---|---|
| GET | `/analytics/summary` | Funnel counts, response rate, avg time-to-response, ghost rate |

### Ops
| Method | Path | Purpose |
|---|---|---|
| GET | `/health/live` | Liveness probe (K8s) |
| GET | `/health/ready` | Readiness probe (DB reachable) |
| GET | `/metrics` | Prometheus metrics |

**Conventions:** cursor or offset pagination on lists; consistent error envelope `{error: {code, message, details}}`; 401 on missing/invalid JWT; 403 on ownership violation; 422 on validation error (FastAPI default).

---

## 8. Authentication & authorization

**Model:** delegate identity to Google via OpenID Connect. **We never store passwords.** This is the important distinction from "hand-rolling auth": we are not building credential storage, password hashing, or reset flows — we use **Authlib** (which handles PKCE and ID-token verification for us) with Google as the identity provider, then issue our own short-lived session tokens with **PyJWT**. Google-only in v1.

**Flow (v0.2 — refined):**

```mermaid
sequenceDiagram
    participant SPA as React SPA
    participant API as FastAPI
    participant Google as Google OIDC
    participant DB as Postgres

    SPA->>API: GET /auth/google/login
    API->>Google: Redirect (Authorization Code + PKCE)
    Google->>API: GET /auth/google/callback?code=...
    API->>Google: Exchange code, verify ID token (Authlib)
    API->>DB: Upsert user by google_sub
    API->>DB: Store hashed refresh token (rotation-ready)
    API-->>SPA: 302 to app origin + Set-Cookie (httpOnly refresh)
    SPA->>API: On load, POST /auth/refresh (cookie) → access token (in memory)
    SPA->>API: API calls with Authorization: Bearer <access>
    Note over SPA,API: On access expiry, SPA calls /auth/refresh again
```

**Token strategy:**
- **Access token** — JWT, ~15 min, held **in memory** on the client (never localStorage).
- **Refresh token** — ~7 days, stored **hashed** in `refresh_tokens`, delivered as an **httpOnly, Secure, SameSite=Strict** cookie, **rotated on every use**, and **revocable** (logout + a `revoked_at` column).
- **SPA never sees tokens in the URL.** The callback sets the refresh cookie and full-page-redirects to the app (no popup); the SPA then calls `/auth/refresh` to obtain an in-memory access token.

**CSRF (because refresh is cookie-based):** `SameSite=Strict` + require a **custom header** (or double-submit token) on `/auth/refresh`, and restrict the endpoint to the app origin. Because the API is served **same-origin** via the SWA `/api/*` proxy (§12), cross-site cookie exposure is minimized; if a cross-origin fallback is ever used, the backend sets `Access-Control-Allow-Credentials: true` with an explicit origin (never `*`).

**Authorization:** every data query is scoped to the authenticated `user_id`, enforced in a dependency/service layer, not per-endpoint copy-paste.

**Secrets:** Google client ID/secret and JWT signing key live in env vars locally, GitHub Secrets in CI, and Azure Key Vault in cloud (K8s: Key Vault CSI driver). Never committed.

---

## 9. AI feature design (ghosting assessment + follow-up)

### 9.1 Honest framing
The ghosting feature in v1 is an **LLM-based heuristic**, not a trained statistical model. It sends a structured summary of an application to Claude and asks for a risk score with reasoning. Chosen because it needs **no labeled training data**, produces **explainable** output, and is fast to build. Its limitation — stated openly in the README — is that it is not statistically validated against outcomes.

**Naming convention (v0.2):** call it an **"AI risk assessment"** in UI copy; reserve the word **"predictor"** for the README/architecture docs, where the heuristic nature is explained. The §9.4 MLOps path is the honest future story.

### 9.2 Inputs (features)
Derived server-side from the application + its event timeline: days since applied; days since last inbound contact; current stage; number of touchpoints; whether the employer has ever responded; source (referral vs. cold apply vs. board); role seniority hint (best-effort from the title).

### 9.3 Process
1. Load application + events (scoped to user).
2. **Compute `input_hash` over the features.** If it matches the latest stored prediction **and** none of {status changed, new event added, >24h elapsed} is true, **return the cached prediction** (no Claude call).
3. Otherwise build a compact, structured feature summary.
4. Call Claude with a **system prompt that requires JSON-only output** (no prose, no markdown fences).
5. Parse and **validate with Pydantic**:
   ```json
   {
     "risk_score": 0,
     "risk_level": "low | medium | high",
     "reasoning": "string",
     "suggested_action": "string"
   }
   ```
6. Persist to `ghosting_predictions` (with `input_hash`); return to client.

**Follow-up generator:** same pattern — feed application context + tone preference to Claude, return an editable email body. Stored in `followup_drafts`. We **draft only**; sending is out of scope (§2).

### 9.4 Future work — the real MLOps story (Phase 2+, out of v1 scope)
Once enough real labeled outcomes accumulate (application → eventually ghosted vs. responded), train a simple model (logistic regression or gradient boosting) on the same features, evaluate it (precision/recall, calibration), serve it behind the same endpoint, and track model metrics over time. That is the honest path from "LLM heuristic" to "trained model with an MLOps loop," called out so reviewers and future-me know it's intentional.

### 9.5 Cost & reliability controls
- **Haiku-class** model for scoring; **Sonnet-class** only for user-facing follow-up prose.
- **`input_hash` cache** + **material-change rule** above (don't re-score needlessly).
- **Debounce / idempotency** on the "assess" action so double-clicks don't burn API credits.
- **Rate-limit** the AI + auth endpoints (slowapi).
- **Timeout + graceful fallback**: if Claude is slow/unavailable, return a clear "unavailable" state, never a 500 that breaks the board.
- **Mock the Claude client in tests** (no live API calls in CI).

---

## 10. Frontend architecture

- **Structure:** feature-based folders — `features/applications`, `features/auth`, `features/analytics`, plus shared `components`, `lib`, `hooks`, `routes`.
- **Server state:** TanStack Query (queries per resource, mutations invalidate caches). No global store for server data.
- **Client state:** minimal — React context (or Zustand) for auth/session and UI state only.
- **Auth on the client:** access token held **in memory**; refresh via httpOnly cookie; refresh interceptor retries a 401 once after refreshing.
- **Kanban:** dnd-kit; dragging a card issues `PATCH /applications/{id}/status` (optimistic update + rollback on error).
- **Forms:** React Hook Form + Zod; the Zod schema mirrors the backend Pydantic model.
- **Charts:** Recharts on the analytics page.
- **Error/loading UX:** every data view has explicit loading, empty, and error states.

---

## 11. Repository structure (monorepo)

```
apptrackr/
├── frontend/
│   ├── src/
│   │   ├── features/{applications,auth,analytics}/
│   │   ├── components/            # shared UI (shadcn)
│   │   ├── lib/                   # api client, query client, utils
│   │   ├── hooks/
│   │   └── routes/
│   ├── Dockerfile
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── api/v1/                # routers
│   │   ├── core/                  # config, security, logging
│   │   ├── db/                    # session, base
│   │   ├── models/                # SQLAlchemy models
│   │   ├── schemas/               # Pydantic schemas
│   │   └── services/              # ghosting.py, followup.py, claude_client.py, analytics.py
│   ├── alembic/                   # migrations
│   ├── tests/
│   ├── Dockerfile
│   └── pyproject.toml             # uv-managed
├── infra/
│   ├── terraform/
│   │   ├── modules/{acr,aks,postgres,static_web_app,key_vault}/
│   │   └── environments/{demo,showcase}/
│   └── k8s/                       # Kustomize
│       ├── base/
│       └── overlays/{demo,showcase}/
├── .github/workflows/
│   ├── ci.yml
│   ├── cd.yml
│   └── terraform.yml
├── docs/
│   ├── DESIGN.md                  # this file
│   └── diagrams/
├── docker-compose.yml             # local dev (api + postgres)
├── .pre-commit-config.yaml
├── .gitignore
└── README.md
```

---

## 12. Deployment architecture

Two deployment targets by design. This is the core of the DevOps showcase.

```mermaid
flowchart LR
    subgraph GH["GitHub"]
        Repo[Repo] --> GA[GitHub Actions]
    end

    GA -->|build + push| ACR[Azure Container Registry]

    subgraph Free["Target A — Always-on demo ($0)"]
        SWA[Azure Static Web Apps<br/>frontend + /api proxy]
        ACA[Azure Container Apps<br/>backend, scale-to-zero]
        PG1[(Azure Postgres<br/>free tier)]
    end

    subgraph Show["Target B — Kubernetes showcase (on $200 credit, torn down)"]
        AKS[AKS Free tier]
        ING[NGINX Ingress]
        PROM[Prometheus + Grafana]
        PG2[(Azure Postgres)]
    end

    ACR --> ACA
    ACR --> AKS
    GA -.terraform.-> Free
    GA -.terraform.-> Show
```

### Target A — always-on live demo (the URL recruiters click) — **$0/month**
- **Frontend** → Azure Static Web Apps (free). **SWA proxies `/api/*`** to the backend so the app is served under **one origin** (simplifies cookie auth / CORS). *Fallback if SWA routing to a Container Apps backend isn't available in-region: explicit `VITE_API_URL` + full CORS-with-credentials config.*
- **Backend** → Azure Container Apps, **scale-to-zero (min replicas 0)** to stay within the free grant. **Trade-off (v0.2):** scale-to-zero means a ~5–10s cold start on the first request after idle. We accept and **document** this rather than run a warm replica 24/7, which would exceed the free grant and incur cost.
- **Database** → Azure Database for PostgreSQL Flexible Server (free tier; verify in-region availability at build time, else smallest burstable SKU on the $200 credit).
- Deployed automatically by CD on merge to `main`.

### Target B — Kubernetes showcase (proves the DevOps skills) — **ephemeral infra lab, not production**
- **AKS Free tier** (control plane $0), **one small node** (e.g., Standard_B2s).
- **NGINX Ingress**; backend + frontend as K8s Deployments/Services via **Kustomize** (base + overlays).
- **Prometheus + Grafana** via the **kube-prometheus-stack Helm chart**.
- Provisioned by **Terraform**, deployed by a **manual-dispatch GitHub Actions job**.
- Run on the **$200 free credit**, capture screenshots + a short (dated) demo video, then **`terraform destroy`** (documented runbook). The **manifests, Terraform, and pipeline stay in the repo permanently** — that's what proves the skill; the running cluster does not need to stay up.
- **Framing for reviewers:** the README leads with the Target A live URL; the K8s section is explicitly labeled "Infrastructure showcase (ephemeral)"; we do **not** claim AKS is the right fit for this workload at scale.

### Containerization
- **Multi-stage Dockerfiles**, slim runtime base, **non-root** user, healthcheck. Images pushed to **ACR**, tagged by git SHA.

### Infrastructure as Code (Terraform)
- Modules: resource group, ACR, AKS, Postgres, Static Web App, Key Vault.
- Environments: `demo` and `showcase`.
- **State backend: Azure Storage remote state, created during Phase 7 bootstrap.** No Terraform (and no state) before Phase 7. Never commit local `terraform.tfstate`; never use local state in CI.

### CI/CD (GitHub Actions)
| Workflow | Trigger | Steps |
|---|---|---|
| `ci.yml` | PR | ruff + mypy + pytest (backend, testcontainers Postgres); eslint + tsc + vitest (frontend); build both images; Trivy scan |
| `cd.yml` | merge to `main` | build + push to ACR; **run Alembic `upgrade head`** (job/init container) before deploy; deploy Target A; **manual-dispatch** job to deploy Target B |
| `terraform.yml` | PR / manual | `terraform plan` on PR; `terraform apply` on manual dispatch |

### Secrets in Kubernetes
- **Azure Key Vault CSI driver** (Sealed Secrets dropped in v0.2 — CSI driver keeps the Azure-native story).

---

## 13. Observability & monitoring

- **Metrics:** FastAPI exposes `/metrics` (request rate, latency, error rate) + custom metrics (ghosting assessments count, Claude call latency, Claude error rate). Scraped by **Prometheus** on Target B.
- **Dashboards:** **Grafana** — API golden signals + AI usage panel.
- **Logging:** structured JSON (structlog) with a per-request correlation ID.
- **Health:** `/health/live` and `/health/ready` wired to K8s liveness/readiness probes.
- **Target A** uses **Azure Application Insights** (lighter than standing up Prometheus for the always-on demo). **Do not** run Prometheus for Target A.

---

## 14. Security considerations

- **HTTPS** everywhere (managed certificates).
- **Same-origin** app + API via SWA proxy; minimizes CORS/CSRF surface.
- **CSRF protection** on the cookie-based `/auth/refresh` (SameSite=Strict + custom header / double-submit).
- **Refresh-token revocation**: hashed, rotated on use, revocable via `revoked_at` + logout.
- **CORS** (fallback cross-origin only): `Access-Control-Allow-Credentials: true` + explicit origin, never `*`.
- **Secrets** in Key Vault / GitHub Secrets; never committed. `.env` is gitignored.
- **Input validation** on every boundary (Pydantic server-side, Zod client-side).
- **Rate limiting** on AI + auth endpoints (slowapi); **debounce/idempotency** on AI calls.
- **JWT hygiene:** short-lived access tokens, in-memory on the client, rotating refresh tokens.
- **DB least privilege:** app connects with a non-admin role.
- **Dependency scanning:** Dependabot + `pip-audit` + `npm audit` in CI.
- **Image scanning:** Trivy in CI (DevSecOps).
- **No secrets or PII in logs.**

---

## 15. Testing strategy

| Layer | Tools | Notes |
|---|---|---|
| Backend unit/integration | pytest, pytest-asyncio, httpx test client, **testcontainers** Postgres | Factory fixtures; **mock Claude** |
| Auth integration | pytest | **Mock the Google token exchange; assert 403 on cross-user access** |
| Claude client | pytest | Define a **protocol/interface**, mock it, and **assert Pydantic rejects malformed LLM JSON** |
| Frontend component | Vitest + React Testing Library | MSW to mock API |
| E2E (optional, later) | Playwright | Happy-path smoke — skippable in v1 |
| Schema parity | manual (optional script) | Manual Zod ↔ OpenAPI parity for ~10 schemas is fine in v1; don't over-build |

- Coverage target ~80% on backend services.
- CI **fails** on lint, type, or test errors.
- README shows CI status + coverage badges.

---

## 16. Environments & configuration

| Env | Frontend | Backend | DB | Config source |
|---|---|---|---|---|
| Local | Vite dev server | uvicorn (docker-compose) | Postgres container | `.env` |
| Demo (Target A) | Static Web Apps (+/api proxy) | Container Apps (scale-to-zero) | Azure Postgres free tier | Key Vault + GH Secrets |
| Showcase (Target B) | in-cluster / SWA | AKS | Azure Postgres | Key Vault CSI + GH Secrets |

Twelve-factor config: everything environment-specific comes from env vars, never hardcoded.

---

## 17. Phased build plan (milestones)

Ordered so each phase produces something demonstrable and de-risks the next. Estimates assume ~8–12 hrs/week, solo.

| Phase | Deliverable | Key work | Exit criteria |
|---|---|---|---|
| **0. Scaffold** *(1 wk)* | Repo + tooling + CI skeleton | Monorepo structure, ruff/mypy/eslint/prettier, pre-commit, docker-compose, empty CI | `docker compose up` starts Postgres + API; `GET /health/live` → 200; CI runs linters/type-checks on PR |
| **1. Backend core** *(1.5–2 wk)* | Applications + events CRUD API + tests | SQLAlchemy models + Alembic (all tables except `refresh_tokens`), routers with a **hardcoded test-user stub** until auth, schemas, pagination, error envelope, pytest (testcontainers) | Full apps/events API tested; OpenAPI at `/docs` |
| **2. Auth** *(1.5–2 wk)* | Google sign-in + user scoping | Authlib OIDC (PKCE), PyJWT access + refresh rotation, `refresh_tokens` table, `/auth/*`, replace stub with real `user_id` dependency, frontend login/refresh interceptor | Google sign-in works locally; user A cannot access user B's data (403) |
| **3. Frontend core** *(2 wk)* | Kanban board + auth flow | Layout, login/logout, applications list, dnd-kit board, detail + timeline, RHF+Zod forms, TanStack Query optimistic updates | End-to-end local demo: sign in → add apps → drag columns → log events |
| **4. AI — ghosting** *(1 wk)* | Assessment endpoint + UI | `claude_client.py` interface, feature builder, Pydantic-validated JSON, rate limit, timeout fallback, `input_hash` cache + debounce, risk badge UI | Assessment works with mocked Claude in CI; graceful degradation when API down |
| **5. AI — follow-up + analytics** *(1–1.5 wk)* | Draft generator + dashboard | Follow-up endpoint + editable UI, analytics summary + Recharts *(analytics deferrable if behind)* | **MVP complete locally — ship before any cloud work** |
| **6. Containerize** *(3–5 d)* | Dockerized app | Multi-stage Dockerfiles, non-root, healthchecks, prod-like compose profile, Trivy in CI | Images build + run via compose; Trivy passes |
| **7. Cloud (Target A)** *(1–1.5 wk)* | Live free demo online | Terraform (RG, ACR, Postgres, Container Apps, SWA, Key Vault), remote state, CD build→push→migrate→deploy, App Insights | **Public HTTPS demo URL in README** |
| **8. Kubernetes (Target B)** *(1 wk, manual)* | AKS deploy + manual CD job | Kustomize base+overlays, NGINX Ingress, ACR pull, manual workflow (terraform apply → deploy → smoke test), **documented `terraform destroy` runbook + demo video script** | Cluster runs; teardown documented |
| **9. Observability + DevSecOps** *(3–5 d)* | Grafana dashboard + scans | kube-prometheus-stack (Helm) on Target B, Grafana dashboard (golden signals + AI metrics), Dependabot + pip-audit + npm audit | Dashboard live during showcase; scans in CI |
| **10. Polish** *(3–5 d)* | README, demo video, résumé bullets | Architecture diagram, live URL, honest AI disclaimer, 60-sec demo, CI/coverage badges | Repo is recruiter-ready |

**MVP cut line:** Phases 0–5 = a working, demoable product. Phases 6–10 = the DevOps showcase. **Cut order if time is tight:** analytics dashboard → prediction-history endpoint → extra event types (start with `applied`, `email_received`, `interview_scheduled`, `note`) → Playwright. **Do not cut:** auth, ownership scoping, Kanban CRUD, one AI feature (ghosting), basic tests + CI.

**Suggested milestone timeline**

| Milestone | Phases | Target |
|---|---|---|
| MVP (local demo) | 0–5 | ~8–10 weeks |
| Live recruiter URL | +6–7 | +2–3 weeks |
| Full DevOps showcase | +8–10 | +2–3 weeks |

Total: ~12–16 weeks part-time for the complete vision; MVP alone demoable in ~8–10 weeks.

---

## 18. Cost analysis

**Out-of-pocket target: $0.**

- **Target A (live demo):** runs entirely on Azure **always-free tiers** (Static Web Apps, Container Apps free grant with **scale-to-zero**, Postgres free tier) → **$0/month indefinitely** (first-load cold start accepted).
- **Target B (Kubernetes):** AKS **Free tier** control plane = **$0**; a single small node is paid from the **$200 free credit** (30 days). Spin up → demo → `terraform destroy`. During the credit window Azure **blocks charges** beyond the credit unless the account is manually upgraded. **$0 out of pocket.**
- **Claude API:** small, controlled usage (Haiku for scoring, cache + debounce, rate limits). Budget a few dollars of credit; negligible for demo-scale traffic.
- **Worst case:** leaving the AKS node running past the credit **and** manually upgrading → ~**$30–40/month** for one node. The workflow is designed so this never happens.

**Repo artifacts (Dockerfiles, K8s manifests, Terraform, CI/CD) cost nothing and live in GitHub forever — they are what actually prove the skills to a recruiter.**

---

## 19. Decisions (resolved — was "open questions")

All open questions from v0.1 are now settled, per Cursor's review and reconciliation.

1. **Auth: build vs. buy → BUILD (Authlib + Google OIDC).** Google-only in v1; Authlib handles PKCE + ID-token verification; **PyJWT only** (python-jose dropped); refresh tokens stored server-side hashed with rotation + a revocation table.
2. **Ghosting framing → keep LLM heuristic + honest docs.** "AI risk assessment" in UI copy; "predictor" reserved for docs; trained-model path is §9.4 future work.
3. **Database → Azure Postgres Flexible Server.** Verify free tier in-region at build time; fallback = smallest burstable SKU on the $200 credit.
4. **Scope → MVP = Phases 0–5.** Cut order and do-not-cut list in §17.
5. **Kubernetes → ephemeral showcase, not production.** Framed explicitly (README leads with Target A URL; K8s labeled "Infrastructure showcase (ephemeral)"; teardown documented + dated).
6. **Manifests → Kustomize** for the app (base/overlays), **Helm** only for kube-prometheus-stack — exposure to both.
7. **Terraform state → Azure Storage remote backend from Phase 7.** No Terraform/state before then; no local state in CI.
8. **Repo → monorepo.**
9. **Gaps → incorporated** (see §21 changelog): CSRF on refresh, refresh revocation table, `input_hash` cache + debounce, Alembic-in-CD, Key Vault CSI driver, SWA same-origin routing, centralized `last_activity_at`, auto `status_change` events, auth/Claude test coverage.

**One reviewer point I adjusted (author's call):** Cursor suggested Container Apps `min replicas = 1` to avoid cold starts. That would exceed the free grant and cost money, breaking the $0 goal, so v0.2 uses **scale-to-zero** and documents the cold start instead.

---

## 20. Glossary

- **OIDC** — OpenID Connect; identity layer on top of OAuth2.
- **PKCE** — Proof Key for Code Exchange; secures the OAuth authorization-code flow.
- **JWT** — JSON Web Token; signed session token.
- **AKS** — Azure Kubernetes Service (managed Kubernetes).
- **ACR** — Azure Container Registry.
- **IaC** — Infrastructure as Code (Terraform here).
- **CI/CD** — Continuous Integration / Continuous Delivery (GitHub Actions here).
- **SWA** — Azure Static Web Apps.
- **CSI driver** — Container Storage Interface driver; here, mounts Key Vault secrets into K8s pods.
- **Ghosting** — an application going silent with no rejection or response.
- **MLOps** — practices for deploying/monitoring ML models (future work here, §9.4).

---

## 21. Changelog — v0.1 → v0.2

Incorporated Cursor's design review. Material changes:

- **Auth hardening:** PKCE + ID-token verification via Authlib made explicit; **python-jose dropped, PyJWT only**; added `refresh_tokens` revocation table (hashed, rotated, revocable); **CSRF protection** on cookie-based `/auth/refresh`; explicit SPA token-handoff (callback → cookie + redirect → SPA calls `/auth/refresh` for an in-memory access token); refined auth sequence diagram.
- **Deployment:** **same-origin** app+API via SWA `/api/*` proxy (with cross-origin fallback); **Alembic migrations run in CD** before deploy; **Key Vault CSI driver** (Sealed Secrets dropped); **Kustomize** for app manifests, **Helm** for kube-prometheus-stack; **Terraform remote state from Phase 7 only**.
- **$0 refinement (author's adjustment to Cursor):** Container Apps **scale-to-zero** + documented cold start, instead of a warm `min=1` replica that would incur cost.
- **Data model / logic:** added `refresh_tokens` and `input_hash`; centralized `last_activity_at` maintenance; `PATCH /status` auto-inserts a `status_change` event; hard-delete cascade confirmed.
- **AI:** concrete material-change rule (status change / new event / >24h) + `input_hash` cache; **debounce/idempotency** on the assess action; UI copy "AI risk assessment" vs. docs "predictor".
- **Testing:** added auth integration tests (mock Google, 403 paths) and Claude-client protocol + malformed-JSON validation; schema parity downgraded to optional/manual.
- **Plan:** phases now carry **exit criteria + estimates**; Phase 1 uses a hardcoded test-user stub until Phase 2 auth; added the milestone timeline; explicit MVP cut order.

---

*End of design document `v1.0` — FINAL. Approved for build; execution follows §17 via Claude Code.*
