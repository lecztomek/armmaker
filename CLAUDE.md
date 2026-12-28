# ArmMaker

## Token budget & delegation

Goal: minimum total tokens (incl. cached). Main session stays on Opus (keeps prompt cache).

Delegate only when it saves tokens — a subagent starts cold, so tiny lookups (1–2 Grep/Read calls) are cheaper done directly in the main session.

| Task | Agent | Model |
|---|---|---|
| Find files/symbols, explore repo, read logs, simple mechanical tasks | `scout` | Haiku |
| Implement from clear spec, refactor, tests, code review | `builder` | Sonnet |
| Architecture, hard debugging, design trade-offs | `architect` | Opus |

Rules:
- Pass only necessary context: goal, exact files/paths, constraints, expected output format. Never paste whole files the agent can read itself.
- Require concise results (agents' prompts enforce length limits).
- One agent at a time by default; parallel only for truly independent, large tasks.
- Don't re-analyze what an agent already returned; don't ask two agents the same question.
- Main session: keep replies short, avoid re-reading files already in context.

## Project

Private armwrestling training tracker: a web app published on GitHub Pages, Polish UI, kilograms.
Top priority: it must work great on a phone (check every UI change at phone size). Full spec: `docs/spec.md`.

- Commit and push finished changes straight to `main`, without asking.
- The repo is public: never commit the user's personal data (body measurements, records, training weights, health data, Excel files).
- Backend: Firebase (own project, separate from robomaker-studio): Google sign-in, Firestore with offline persistence, each user reads and writes only `users/{uid}/**`.
