# AppTrackr

Job application tracker with an AI ghosting risk assessment, follow-up email drafting, and analytics.

Full design and phased build plan: [`docs/DESIGN.md`](docs/DESIGN.md). Working agreement and conventions: [`CLAUDE.md`](CLAUDE.md).

## Local development

```bash
docker compose up
```

- API: http://localhost:8000 (`GET /health/live`)
- Postgres: localhost:5432

Backend and frontend can also be run standalone — see `CLAUDE.md` for commands.
