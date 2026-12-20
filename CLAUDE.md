# Gatarefa

Backend for **Gatarefa**, a mobile app where a couple shares the household routine: recurring tasks with subtasks, a real-time shared checklist, fair assignment (fixed, rotating or open) and reminders. The product goal is to take nagging out of the relationship: the app reminds, records and shows who did what, so neither partner has to. This backend is the single source of truth for the iOS/Android clients.

## Before any task

1. Requirements live in [`../documentation.md`](../documentation.md). It is the source of truth for product behaviour: every requirement has a stable ID (`RF-xx` functional, `RNF-xx` non-functional, `RN-xx` business rule, `Q-xx` open question). Cite these IDs in plans, tests and commit bodies. Its glossary (§1.5) is the domain vocabulary; use those terms in code.
2. Requirements marked `†` and open questions `Q-xx` are undecided: ask the user before implementing anything that depends on them.

## Language

- Conversation with the user: Brazilian Portuguese.
- Code, identifiers, error messages, comments, commit messages and project docs: English.
- User-facing app text is pt-BR via translation keys (RNF-35), never hardcoded strings.

## Stack

- **Runtime and package manager:** Bun (version pinned in `package.json` → `packageManager`). Use `bun` / `bunx`, never npm, yarn or pnpm. Let Bun regenerate `bun.lock`; never edit it by hand.
- **Language:** TypeScript in strict mode with `noUncheckedIndexedAccess` and `verbatimModuleSyntax` (use `import type` for type-only imports).
- **Lint and format:** Biome (tabs, double quotes, organized imports).
- **Tests:** `bun test`. Unit tests live in `tests/`, mirroring the path of the file under test inside `src/` (`src/shared/domain/domain-error.ts` → `tests/shared/domain/domain-error.test.ts`). Tests import production code through the `@/` alias for `src/` (`import { DomainError } from "@/shared/domain/domain-error.ts"`). Integration tests go in `tests/integration/`. Thin adapters that only delegate to a third-party API (`SystemClock`, `UuidV7IdGenerator`) get no tests.
- **Database:** PostgreSQL 17 (Q-02), run locally with `docker compose`. Access goes through Drizzle ORM on Bun's native SQL driver (`drizzle-orm/bun-sql`). Each module declares its tables in `infrastructure/persistence/schema.ts`. Migrations are SQL files in `drizzle/`, generated with `bun run db:generate` and committed; `db:migrate` applies them with Drizzle's migrator, not `drizzle-kit migrate`, which would need a second driver. Never use `drizzle-kit push` (RNF-26, RNF-27).

Scripts are in `package.json`. The green gate before every commit is `bun run typecheck`, `bun run lint:check` and `bun test`, all passing.

## Architecture

A modular monolith with hexagonal layers (ports and adapters). Most files under `src/` are still empty placeholders that fix the intended structure; fill them in rather than inventing a parallel layout.

```
src/
  main.ts                     composition root: wires adapters into use cases and starts the HTTP server
  shared/                     cross-module building blocks, same four layers
  modules/<module>/
    domain/                   entities, value objects and business rules; pure TypeScript, no I/O
    application/
      use-cases/              one file per use case (register-user.ts, login.ts, ...)
      ports/                  interfaces the use cases depend on (repositories, hasher, clock, ...)
    infrastructure/           adapters implementing the ports (drizzle-*, in-memory-*, bun-*, ...)
    presentation/             HTTP routes and guards: parse and validate input, call a use case, map the result
```

Modules: `identity` (accounts, sessions, password reset), `households` (household, invites, membership), `tasks` (task rules, occurrences, checklist), `notifications` (push, reminders, quiet hours) and `insights` (weekly progress, mascot mood).

Rules that keep the layers honest:

- Dependencies point inward: `presentation → application → domain`. `infrastructure` implements `application/ports`. The domain imports nothing outside itself and `shared/domain`.
- Time, IDs and logging always come through ports (`Clock`, `IdGenerator`, `Logger` in `shared/application`). Tests use `FixedClock` and `SequentialIdGenerator`; production uses `SystemClock` and UUID v7.
- Every port gets an in-memory adapter alongside the real one, so use cases are tested without a database.
- A module reaches another module only through that module's application layer, never its tables or infrastructure.
- File names are kebab-case and say what the file holds (`drizzle-user-repository.ts`, `hs256-token-signer.ts`).

## Domain gotchas

These cost the most when missed; full rules are in `../documentation.md` §4.

- **Rule vs occurrence (RN-01, RN-02).** A `Task` is the recurrence rule; an `Occurrence` is one dated instance with its own copy of the subtasks. Editing a task touches only future, untouched occurrences. History is never rewritten.
- **Household isolation (RNF-04).** Every query is scoped by the authenticated user's `household_id`. A missing scope is a security bug, not a style issue.
- **Time zones (RNF-16).** Due dates are local dates in the household's `timezone`; instants (`done_at`, `completed_at`) are UTC. Weeks run Monday to Sunday in the household time zone. Account for daylight saving time.
- **Derived, not stored.** "Overdue" (RN-10), weekly progress (RN-11) and mascot mood (RN-12) are computed on read.
- **Idempotent writes (RNF-13).** Checking a subtask receives the desired state (`is_done`), never a toggle.
- **Member limit (RN-13).** At most 2 members per household in the MVP, enforced in the application layer, not the database. The model must stay ready for N members.
- **Points (RF-55).** The points field and ledger exist but stay empty in the MVP.

## API conventions

- REST + JSON under the `/v1` prefix (RNF-22).
- One error shape everywhere: `{ "error": { "code": "...", "message": "..." } }` with standard HTTP status codes (RNF-23). Domain failures are `DomainError`s mapped to this shape in `shared/presentation/http/errors.ts`.
- `400 malformed_request` when the body is not JSON or lacks the expected shape (missing field, wrong type); `422` when a well-formed value breaks a rule (`validation_error` from the schema, or the domain code such as `password_too_short`). `parseJsonBody` in `shared/presentation/http/validation.ts` makes this split; route error maps send domain rule violations to 422.
- Lists paginate with `limit` and `cursor` (RNF-24).
- Logs are structured JSON lines and never contain passwords, tokens or task content (RNF-12, RNF-29).

## Git

- Branches are named after their GitHub issue: `<issue-number>-<kebab-summary>` (e.g. `7-configure-biome-for-lint-and-format`). Work lands on `master` through pull requests.
- Commits are atomic (one logical change) and green (passing the gate above).
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org): `<type>(<scope>): <imperative lowercase subject>`, e.g. `feat(tasks): add weekly recurrence`. Types: `feat`, `fix`, `refactor`, `test`, `docs`, `build`, `ci`, `chore`. The scope is the module (`shared`, `identity`, `households`, `tasks`, `notifications`, `insights`) and is left out for repo-wide changes. The body cites the requirement IDs involved; the footer references the issue (`Refs: #18`).
- Leave out `Co-Authored-By` lines in commits and PRs.
