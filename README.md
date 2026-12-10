# Gatarefa

Backend for **Gatarefa**, a mobile app that helps couples share the household routine. Partners register recurring chores with subtasks, split responsibility (fixed, rotating or open), tick them off on a shared checklist in real time, and get reminders at the right moment, so neither has to nag the other. A cat mascot reflects how the week is going.

This repository is the API and the source of truth for the iOS and Android clients.

> **Status:** early scaffold. The module and layer structure is in place, but most files are still empty placeholders.

## Requirements

Product requirements (MVP scope, business rules, non-functional requirements and open questions) live in [`../documentation.md`](../documentation.md). Each requirement has a stable ID (`RF-xx`, `RNF-xx`, `RN-xx`, `Q-xx`) for use in issues, commits and tests.

## Tech stack

- [Bun](https://bun.sh) runtime and package manager
- TypeScript (strict)
- [Biome](https://biomejs.dev) for linting and formatting
- `bun test` for tests
- PostgreSQL with [Drizzle ORM](https://orm.drizzle.team) and versioned SQL migrations

## Getting started

Prerequisites: Bun, at the version pinned in `package.json` (`packageManager`), and Docker with Compose.

```sh
bun install
cp .env.example .env        # development values; Bun loads .env automatically
docker compose up -d --wait # PostgreSQL 17 on localhost:5432, database gatarefa_local
bun run db:migrate
bun run dev
```

The database keeps its data in the `database-data` named volume, so it survives `docker compose down`. Use `docker compose down -v` to start from an empty database.

### Configuration

The API validates its environment at startup and exits with a list of every missing or invalid variable.

| Variable       | Required | Default | Notes                                   |
| -------------- | -------- | ------- | --------------------------------------- |
| `DATABASE_URL` | yes      |         | `postgres://` URL                       |
| `JWT_SECRET`   | yes      |         | at least 32 characters                  |
| `PORT`         | no       | `3000`  | integer from 1 to 65535                 |
| `LOG_LEVEL`    | no       | `info`  | one of `debug`, `info`, `warn`, `error` |

## Scripts

| Command               | What it does                              |
| --------------------- | ----------------------------------------- |
| `bun run dev`         | Run the app in watch mode                 |
| `bun run typecheck`   | Type-check with `tsc --noEmit`            |
| `bun run lint:check`  | Check lint and formatting with Biome      |
| `bun run lint:fix`    | Apply Biome fixes and formatting          |
| `bun run db:generate` | Generate a SQL migration from the schemas |
| `bun run db:migrate`  | Apply pending migrations, in order        |
| `bun test`            | Run the test suite                        |

## Project structure

A modular monolith with hexagonal layers:

```
src/
  main.ts            composition root
  shared/            cross-module building blocks
  modules/<module>/
    domain/          entities and business rules, no I/O
    application/     use cases and the ports they depend on
    infrastructure/  adapters implementing the ports (database, security, email, ...)
    presentation/    HTTP routes and guards
drizzle/             SQL migrations, generated and committed (never `drizzle-kit push`)
tests/               unit tests, mirroring the src/ layout
tests/integration/   integration tests
```

Modules: `identity`, `households`, `tasks`, `notifications` and `insights`.

## Contributing

- Branches are named after their GitHub issue: `<issue-number>-<kebab-summary>`.
- Commits are small, single-purpose, and pass `typecheck`, `lint:check` and `test`.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org) (`feat(tasks): add weekly recurrence`).

## License

[MIT](LICENSE)
