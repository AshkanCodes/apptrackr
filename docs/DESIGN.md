# AppTrackr — Software Design Document

| | |
|---|---|
| **Project** | AppTrackr — Job Application Tracker with AI Ghosting Predictor |
| **Author** | Ashkan |
| **Status** | Draft `v0.1` — for review |
| **Last updated** | 2026-07-03 |
| **Reviewers** | Cursor (technical consultant), Claude (author/pair) |

---

## 0. About this document (read me first — for Cursor)

**What we're building.** AppTrackr is a full-stack web app that helps a job seeker track every application they've submitted through a Kanban board, log each interaction (emails, interviews, status changes), and — the headline feature — get an **AI "ghosting predictor"** that estimates how likely a given application is to go silent and suggests a next action. It also generates follow-up email drafts and shows analytics (funnel, response rate, ghost rate). The app is built with a React/TypeScript frontend, a FastAPI (Python) backend, PostgreSQL, and the Anthropic Claude API for the AI features. It deploys to Azure, with a full DevOps pipeline (Docker, Kubernetes, Terraform, GitHub Actions, Prometheus/Grafana).

**Why this project exists.** This is a portfolio project. Its explicit purpose is to demonstrate hireable, in-demand skills for IT/DevOps/software-engineering roles — so the DevOps and deployment layer is deliberately more thorough than a simple CRUD app would need. That "over-engineering" is intentional and is a design goal, not an accident. See §2 (Goals) and §12 (Deployment).

**What this document is for.** This is the authoritative design spec. It defines scope, architecture, tech choices, data model, APIs, deployment, and a phased build plan **before** implementation begins. It exists so that an AI coding assistant (Cursor) and a human (Ashkan) share one source of truth, and so implementation is a matter of executing an agreed plan rather than improvising.

**What I'm asking Cursor to do.** Please review this document as a senior engineer reviewing a design before a sprint. Specifically, look for:
1. **Technical soundness** — anything wrong, fragile, or a bad practice.
2. **Gaps** — anything important that's missing (edge cases, failure modes, security holes).
3. **Over-engineering vs. justified showcase** — flag where complexity isn't worth it, *but* note that DevOps depth is an intentional goal (§2).
4. **Sequencing** — is the phased plan in §17 realistic and correctly ordered for a solo, early-career dev who also works and job-hunts?
5. **Open questions** — see §19; weigh in on each.

Concrete decisions I want a second opinion on are collected in **§19 (Open Questions & Decisions to Validate)**. Please respond to those directly.

---

## 1. Overview & problem statement

Job seekers apply to dozens or hundreds of roles and lose track of where each one stands. Spreadsheets are manual and give no insight. The two real pain points:

1. **Tracking** — what did I apply to, what stage is it in, when did I last hear back, what should I do next?
2. **Uncertainty** — most applications go silent ("ghosting") with no signal. Knowing *which* ones are likely dead lets the seeker stop waiting and redirect effort, and knowing which are worth a nudge lets them follow up at the right time.

AppTrackr solves (1) with a Kanban tracker + interaction timeline, and (2) with an LLM-based ghosting risk score + suggested action + generated follow-up email.

---

## 2. Goals & non-goals

### Product goals
- Track applications through a pipeline (Kanban board) with full CRUD.
- Log a timeline of events per application (applied, email sent/received, interview, status change, note).
- Produce an explainable "ghosting risk" score and suggested next action per application (AI).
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

---

## 3. Users & core user stories

Primary user: an individual job seeker (i.e., the author is the first user).

- As a user, I can sign in with Google so I don't manage a password.
- As a user, I can add an application (company, role, link, source, date applied, status).
- As a user, I can drag an application between pipeline columns to change its status.
- As a user, I can open an application and see/add a timeline of events.
- As a user, I can click "Predict ghosting" and see a risk score, reasoning, and a suggested action.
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
        Static[Static frontend assets + CDN]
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

    UI -->|HTTPS JSON| API
    Static -.serves.-> UI
    API --> Auth
    Auth <-->|OAuth2 / OIDC| Google
    API --> DB
    Ghost -->|prompt| Claude
    Followup -->|prompt| Claude
    Analytics --> DB
```

**Request flow (predict ghosting), simplified:**

```mermaid
sequenceDiagram
    participant U as User (SPA)
    participant A as FastAPI
    participant DB as Postgres
    participant C as Claude API

    U->>A: POST /applications/{id}/predict-ghosting (JWT)
    A->>A: Verify JWT, resolve user_id
    A->>DB: Load application + event timeline (scoped to user_id)
    A->>A: Build structured feature summary + prompt
    A->>C: Messages request (JSON-only system prompt)
    C-->>A: {risk_score, risk_level, reasoning, suggested_action}
    A->>A: Validate JSON with Pydantic
    A->>DB: Insert ghosting_prediction row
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
| Alembic | DB migrations | Versioned schema changes |
| Authlib | OAuth2 / OIDC client | Vetted library — do **not** hand-roll auth |
| python-jose / PyJWT | JWT issue/verify | Session tokens |
| Anthropic Python SDK | Claude API | AI features |
| uv | Dependency + venv manager | Fast, modern, reproducible |
| slowapi | Rate limiting | Protect Claude endpoints |
| structlog | Structured logging | JSON logs, correlation IDs |
| prometheus-fastapi-instrumentator | Metrics | Exposes `/metrics` for Prometheus |

### Data
| Choice | Purpose | Why |
|---|---|---|
| PostgreSQL | Primary datastore | Relational fit; SQL is non-negotiable on résumés |
| Azure Database for PostgreSQL (Flexible Server) | Managed Postgres | Keeps the stack on Azure (coherent story); free tier for the demo |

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
| Helm *or* Kustomize | K8s manifests | Templated, environment overlays |
| NGINX Ingress Controller | K8s ingress | Standard ingress |
| Terraform | Infrastructure as Code | Dominant IaC tool |
| GitHub Actions | CI/CD | Author knows it; fastest-growing CI/CD tool |
| Prometheus + Grafana | Observability | Standard modern observability stack |
| Trivy | Image/dependency scanning | DevSecOps touch |
| Azure Key Vault | Secret management | Secrets out of the repo |

### Local dev
| Choice | Purpose |
|---|---|
| docker-compose | One-command local stack (api + postgres) |
| ruff + mypy | Python lint/format + type-check |
| ESLint + Prettier | Frontend lint/format |
| pre-commit | Run linters/format on commit |

---

## 6. Data model

```mermaid
erDiagram
    USERS ||--o{ APPLICATIONS : owns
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

**Authorization at the data layer:** every query is scoped by `user_id`. A user can only read/write rows they own. There is no cross-user access path.

---

## 7. API design

REST, versioned under `/api/v1`. JSON in/out. All non-auth routes require a valid JWT.

### Auth
| Method | Path | Purpose |
|---|---|---|
| GET | `/auth/google/login` | Redirect to Google (OIDC authorization code + PKCE) |
| GET | `/auth/google/callback` | Exchange code, upsert user, issue tokens |
| POST | `/auth/refresh` | Rotate refresh token → new access token |
| POST | `/auth/logout` | Invalidate refresh token / clear cookie |
| GET | `/auth/me` | Current user profile |

### Applications
| Method | Path | Purpose |
|---|---|---|
| GET | `/applications` | List (filters: status, source, search; pagination) |
| POST | `/applications` | Create |
| GET | `/applications/{id}` | Detail (+ latest prediction, event count) |
| PATCH | `/applications/{id}` | Update fields |
| PATCH | `/applications/{id}/status` | Move on Kanban (status change → logs event) |
| DELETE | `/applications/{id}` | Delete |

### Events
| Method | Path | Purpose |
|---|---|---|
| GET | `/applications/{id}/events` | Timeline |
| POST | `/applications/{id}/events` | Add event |

### AI
| Method | Path | Purpose |
|---|---|---|
| POST | `/applications/{id}/predict-ghosting` | Run Claude → store + return prediction |
| GET | `/applications/{id}/predictions` | Prediction history |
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

**Model:** delegate identity to Google via OpenID Connect. **We never store passwords.** This is the important distinction from "hand-rolling auth": we are not building credential storage, password hashing, or reset flows — we use a vetted OIDC library (Authlib) with Google as the identity provider, then issue our own short-lived session tokens.

**Flow:**
1. `GET /auth/google/login` → redirect to Google (Authorization Code flow with PKCE).
2. Google redirects back to `/auth/google/callback` with a code.
3. Backend exchanges the code, verifies the ID token, and **upserts** a user keyed on `google_sub`.
4. Backend issues:
   - **Access token** (JWT, ~15 min) — sent in `Authorization: Bearer` header, held in memory on the client.
   - **Refresh token** (~7 days) — stored in an **httpOnly, Secure, SameSite** cookie; rotated on use.
5. On expiry, client calls `/auth/refresh`.

**Authorization:** every data query is scoped to the authenticated `user_id`. Ownership is enforced in a dependency/service layer, not per-endpoint copy-paste.

**Secrets:** Google client ID/secret and JWT signing key live in env vars locally, GitHub Secrets in CI, and Azure Key Vault in cloud (K8s: Key Vault CSI driver or sealed secrets). Never committed.

> **Open question (see §19):** OIDC via Authlib is more to build and get right than using a managed auth provider. Fallback option is to use a managed auth provider (e.g., Supabase Auth or Azure AD B2C / Entra External ID) purely for the identity piece. Trade-off: more learning + single-vendor (Authlib) vs. faster + less risk (managed). Want Cursor's read.

---

## 9. AI feature design (ghosting predictor + follow-up)

### 9.1 Honest framing
The ghosting predictor in v1 is an **LLM-based heuristic scorer**, not a trained statistical model. It sends a structured summary of an application to Claude and asks for a risk score with reasoning. This is deliberately chosen because it needs **no labeled training data**, produces **explainable** output, and is fast to build. Its limitation — which we state openly in the README — is that it is not statistically validated against outcomes. The genuine ML/MLOps upgrade path is in §9.4.

### 9.2 Inputs (features)
Derived server-side from the application + its event timeline:
- Days since applied.
- Days since last inbound contact (email_received / interview).
- Current stage (status).
- Number of touchpoints (event count).
- Whether the employer has ever responded.
- Source (referral vs. cold apply vs. board).
- Role seniority hint (parsed from title, best-effort).

### 9.3 Process
1. Load application + events (scoped to user).
2. Build a compact, structured feature summary (not raw PII beyond what the user entered).
3. Call Claude with a **system prompt that requires JSON-only output**, no prose, no markdown fences.
4. Parse and **validate with Pydantic**:
   ```json
   {
     "risk_score": 0,
     "risk_level": "low | medium | high",
     "reasoning": "string",
     "suggested_action": "string"
   }
   ```
5. Persist to `ghosting_predictions`; return to client.

**Follow-up generator:** same pattern — feed application context + tone preference to Claude, return an editable email body. Stored in `followup_drafts`. We **draft only**; sending is out of scope (§2).

### 9.4 Future work — the real MLOps story (Phase 2+, out of v1 scope)
Once enough real labeled outcomes accumulate (application → eventually ghosted vs. responded), train a simple model (logistic regression or gradient boosting) on the same features, evaluate it (precision/recall, calibration), serve it behind the same endpoint, and track model metrics over time. That is the honest path from "LLM heuristic" to "trained model with an MLOps loop," and it's called out here so reviewers and future-me know it's intentional, not overlooked.

### 9.5 Cost & reliability controls
- Use a **Haiku-class** model for scoring (cheap); **Sonnet-class** only for user-facing follow-up prose.
- **Cache**: don't re-score unless the application's state materially changed.
- **Rate-limit** the AI endpoints (slowapi).
- **Timeout + graceful fallback**: if Claude is slow/unavailable, return a clear "prediction unavailable" state, never a 500 that breaks the board.
- **Mock the Claude client in tests** (no live API calls in CI).

---

## 10. Frontend architecture

- **Structure:** feature-based folders — `features/applications`, `features/auth`, `features/analytics`, plus shared `components`, `lib`, `hooks`, `routes`.
- **Server state:** TanStack Query (queries per resource, mutations invalidate caches). No global store for server data.
- **Client state:** minimal — React context (or Zustand) for auth/session and UI state only.
- **Auth on the client:** access token held **in memory** (not localStorage); refresh via httpOnly cookie. This avoids XSS token theft.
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
│   └── k8s/                       # manifests or helm/ chart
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
├── .gitignore
└── README.md
```

> **Open question (§19):** monorepo (above) vs. two repos. Recommendation: monorepo — simpler for a solo dev and easier to show one cohesive project to recruiters.

---

## 12. Deployment architecture

There are **two deployment targets** by design. This is the core of the DevOps showcase.

```mermaid
flowchart LR
    subgraph GH["GitHub"]
        Repo[Repo] --> GA[GitHub Actions]
    end

    GA -->|build + push| ACR[Azure Container Registry]

    subgraph Free["Target A — Always-on demo ($0)"]
        SWA[Azure Static Web Apps<br/>frontend]
        ACA[Azure Container Apps / App Service<br/>backend]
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
- **Frontend** → Azure Static Web Apps (free).
- **Backend** → Azure Container Apps (free monthly grant) or App Service F1.
- **Database** → Azure Database for PostgreSQL Flexible Server (free tier).
- Deployed automatically by CD on merge to `main`.

### Target B — Kubernetes showcase (proves the DevOps skills)
- **AKS Free tier** (control plane $0), **one small node** (e.g., Standard_B2s).
- **NGINX Ingress** for routing; backend + frontend as K8s Deployments/Services.
- **Prometheus + Grafana** via the kube-prometheus-stack Helm chart.
- Provisioned by **Terraform**, deployed by a **gated/manual GitHub Actions job**.
- Run on the **$200 free credit**, capture screenshots + a short demo video, then **`terraform destroy`**. The **manifests, Terraform, and pipeline stay in the repo permanently** — that's what proves the skill; the running cluster does not need to stay up.

### Containerization
- **Multi-stage Dockerfiles**, slim runtime base, **non-root** user, healthcheck.
- Images pushed to **ACR**, tagged by git SHA.

### Infrastructure as Code (Terraform)
- Modules: resource group, ACR, AKS, Postgres, Static Web App, Key Vault.
- Environments: `demo` and `showcase`.
- State backend: Azure Storage (or local to start — see §19).

### CI/CD (GitHub Actions)
| Workflow | Trigger | Steps |
|---|---|---|
| `ci.yml` | PR | ruff + mypy + pytest (backend); eslint + tsc + vitest (frontend); build both images; Trivy scan |
| `cd.yml` | merge to `main` | build + push to ACR; deploy Target A; **manual-dispatch** job to deploy Target B |
| `terraform.yml` | PR / manual | `terraform plan` on PR; `terraform apply` on manual dispatch |

---

## 13. Observability & monitoring

- **Metrics:** FastAPI exposes `/metrics` (request rate, latency, error rate) + custom metrics (ghosting predictions count, Claude call latency, Claude error rate). Scraped by **Prometheus**.
- **Dashboards:** **Grafana** — API golden signals + AI usage panel.
- **Logging:** structured JSON (structlog) with a per-request correlation ID.
- **Health:** `/health/live` and `/health/ready` wired to K8s liveness/readiness probes.
- For **Target A**, use Azure Monitor / Application Insights (lighter than standing up Prometheus for the always-on demo).

---

## 14. Security considerations

- **HTTPS** everywhere (managed certificates).
- **Secrets** in Key Vault / GitHub Secrets; never committed. `.env` is gitignored.
- **CORS** restricted to the known frontend origin.
- **Input validation** on every boundary (Pydantic server-side, Zod client-side).
- **Rate limiting** on AI + auth endpoints (slowapi).
- **JWT hygiene:** short-lived access tokens, rotating refresh tokens, httpOnly cookies.
- **DB least privilege:** app connects with a non-admin role.
- **Dependency scanning:** Dependabot + `pip-audit` + `npm audit` in CI.
- **Image scanning:** Trivy in CI (DevSecOps).
- **No secrets or PII in logs.**

---

## 15. Testing strategy

| Layer | Tools | Notes |
|---|---|---|
| Backend unit/integration | pytest, pytest-asyncio, httpx test client | Factory fixtures; test DB via container; **mock Claude** |
| Frontend component | Vitest + React Testing Library | MSW to mock API |
| E2E (optional, later) | Playwright | Happy-path smoke |
| Contract | Zod ↔ Pydantic parity check | Keep client/server schemas aligned |

- Coverage target ~80% on backend services.
- CI **fails** on lint, type, or test errors.
- README shows CI status + coverage badges.

---

## 16. Environments & configuration

| Env | Frontend | Backend | DB | Config source |
|---|---|---|---|---|
| Local | Vite dev server | uvicorn (docker-compose) | Postgres container | `.env` |
| Demo (Target A) | Static Web Apps | Container Apps / App Service | Azure Postgres free tier | Key Vault + GH Secrets |
| Showcase (Target B) | in-cluster / SWA | AKS | Azure Postgres | Key Vault + GH Secrets |

Twelve-factor config: everything environment-specific comes from env vars, never hardcoded.

---

## 17. Phased build plan (milestones)

Ordered so each phase produces something demonstrable and de-risks the next. Estimates assume solo, part-time.

| Phase | Deliverable | Key work |
|---|---|---|
| **0. Scaffold** *(in progress)* | Repo + tooling + CI skeleton | Monorepo structure, ruff/mypy/eslint/prettier, pre-commit, docker-compose, empty CI |
| **1. Backend core** | Applications CRUD API + tests | SQLAlchemy models, Alembic migrations, schemas, routers, pytest |
| **2. Auth** | Google sign-in + user scoping | Authlib OIDC, JWT issue/refresh, ownership enforcement |
| **3. Frontend core** | Kanban board + auth flow | Layout, login, applications list, dnd-kit board, forms |
| **4. AI — ghosting** | Predict endpoint + UI | Claude client, feature builder, JSON validation, surface score in UI |
| **5. AI — follow-up + analytics** | Draft generator + dashboard | Follow-up service, analytics summary, Recharts |
| **6. Containerize** | Dockerized app runs via compose | Multi-stage Dockerfiles, non-root, healthchecks |
| **7. Cloud (Target A)** | Live free demo online | Terraform for SWA + Container Apps + Postgres; CD deploy |
| **8. Kubernetes (Target B)** | AKS deploy + manual CD job | Manifests/Helm, Ingress, ACR, spin-up/tear-down workflow |
| **9. Observability + DevSecOps** | Grafana dashboard + scans | Prometheus/Grafana, Trivy, Dependabot |
| **10. Polish** | README, demo video, résumé bullets | Docs, badges, 60-sec demo, architecture diagram |

**MVP cut line:** Phases 0–5 = a working, demoable product. Phases 6–10 = the DevOps showcase. If time is tight, ship 0–5 first and deploy Target A (a live demo) before doing the full Kubernetes layer.

---

## 18. Cost analysis

**Out-of-pocket target: $0.** Summary (details validated against current Azure pricing):

- **Target A (live demo):** runs entirely on Azure **always-free tiers** (Static Web Apps, Container Apps/App Service free tier, Postgres free tier) → **$0/month indefinitely**.
- **Target B (Kubernetes):** AKS **Free tier** control plane = **$0**; a single small node is paid from the **$200 free credit** (30 days). Spin up → demo → `terraform destroy`. During the credit window Azure **blocks charges** beyond the credit unless the account is manually upgraded to pay-as-you-go. **$0 out of pocket.**
- **Claude API:** small, controlled usage (Haiku for scoring, caching, rate limits). Budget a few dollars of credit; effectively negligible for demo-scale traffic.
- **Worst case:** leaving the AKS node running past the credit **and** manually upgrading → ~**$30–40/month** for one node. The workflow is designed so this never happens.

**Repo artifacts (Dockerfiles, K8s manifests, Terraform, CI/CD) cost nothing and live in GitHub forever — they are what actually prove the skills to a recruiter.**

---

## 19. Open questions & decisions to validate (Cursor: please respond to these)

1. **Auth build vs. buy.** OIDC via Authlib (more learning, single vendor) vs. a managed auth provider (Supabase Auth / Entra External ID — faster, safer). Which is the better trade-off for a portfolio project whose goal includes *demonstrating* auth understanding? (§8)
2. **Ghosting predictor framing.** Is the "LLM heuristic now, trained model later" split the right call, and is the honest framing in the README the right move for recruiter credibility? (§9)
3. **Database choice.** Azure Postgres Flexible Server vs. staying with Supabase's managed Postgres. Does keeping everything on Azure (coherent story) outweigh Supabase's convenience? (§5, §12)
4. **Scope realism.** Ten phases for a solo, part-time, early-career dev who also works retail and is job-hunting — is the MVP cut line (Phases 0–5) the right place to draw it? What would you cut further? (§17)
5. **Kubernetes justification.** Is deploying a single-user job tracker to AKS defensible as a *showcase*, or will an experienced reviewer see it as resume-padding? How do we frame it so it reads as intentional? (§2, §12)
6. **Helm vs. Kustomize** for K8s manifests. (§12)
7. **Terraform state backend** — Azure Storage from day one, or local state to start and migrate later? (§12)
8. **Monorepo vs. polyrepo.** (§11)
9. **What's missing?** Anything important not covered — failure modes, edge cases, a security hole, a testing gap, a scaling concern?

---

## 20. Glossary

- **OIDC** — OpenID Connect; identity layer on top of OAuth2.
- **JWT** — JSON Web Token; signed session token.
- **AKS** — Azure Kubernetes Service (managed Kubernetes).
- **ACR** — Azure Container Registry.
- **IaC** — Infrastructure as Code (Terraform here).
- **CI/CD** — Continuous Integration / Continuous Delivery (GitHub Actions here).
- **SWA** — Azure Static Web Apps.
- **Ghosting** — an application going silent with no rejection or response.
- **MLOps** — practices for deploying/monitoring ML models (future work here, §9.4).

---

*End of design document `v0.1`. Prepared for review by Cursor; implementation follows §17 upon sign-off.*
