# Repository Guidelines

## Project Structure & Module Organization

This is a Bun workspace/Turbo monorepo. Application code lives in `apps/`:

- `apps/admin`: SvelteKit admin for event, question, response, review, export, and settings workflows.
- `apps/platform`: SvelteKit applicant/reviewer platform for auth, onboarding, applications, review, and email flows.
- `packages/config-eslint`: shared ESLint config.
- `packages/db`: server-only Drizzle schema, SQLite connection, and migrations.
- `packages/form-schema`: shared form definitions and validation.

Within each app, routes are under `src/routes`, shared utilities and components are under `src/lib`, static assets are in `static`, and translations are in `messages`.

## Build, Test, and Development Commands

- `bun install`: install dependencies; use Bun 1.4.4 and Node 24.
- `bun run db:migrate`: initialize or update the local SQLite database.
- `bun run db:seed`: create synthetic local accounts.
- `bun run dev`: run both app dev servers through Turbo.
- `bun run build`: build all workspaces with Turbo.
- `bun run lint`: run workspace ESLint tasks.
- `bun run format`: format the repository with Prettier.
- `bun run --filter <admin|platform> check`: run `svelte-check` for one app.
- `bun run --filter <admin|platform> test`: run Playwright and Vitest tests for one app.
- `bun run --filter platform machine-translate`: update platform translations through Inlang.

## Coding Style & Naming Conventions

Use TypeScript and Svelte 5. Existing components may use Svelte’s legacy syntax. Prettier uses single quotes, no trailing commas, and `printWidth: 100`; let it handle formatting. Name Svelte components and route-local files in kebab case, such as `data-table-action.svelte`. Keep route helpers beside their route in files like `methods.ts`, `stores.ts`, and `types.ts`. Prefer primitives in `src/lib/components/ui` before adding new component patterns.

## Testing Guidelines

Vitest covers unit tests. Playwright runs the cross-app workflow against an isolated SQLite database. Add focused tests near the code they cover using names such as `*.test.ts` or `*.spec.ts`. For user-facing route changes, include Playwright coverage when practical. Run the relevant app `test` and `check` commands before submitting.

## Commit & Pull Request Guidelines

Recent history uses short Conventional Commit-style messages, for example `feat: platform question paging`, `fix: question circles`, and `refactor: platform root page`. Keep commits scoped.

Pull requests should describe the change, identify the affected app or package, link issues, and include screenshots or recordings for UI changes. Note schema, environment, translation, or generated-type updates.

## Security & Configuration Tips

Do not commit secrets or local environment files. Keep SQLite and uploads in the local Compose volume in production. Commit a Drizzle migration for each schema change.
