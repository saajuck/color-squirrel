# CLAUDE.md

@AGENTS.md

## Commands

```bash
pnpm dev          # dev server
pnpm build        # production build
pnpm lint         # ESLint, zero warnings allowed
pnpm typecheck    # tsc --noEmit
pnpm test         # Vitest, run once (unit tests for lib/)
pnpm check        # lint + typecheck + test + build
```

Unit tests use Vitest (`happy-dom`). They live next to the code as `lib/**/*.test.ts` and cover pure/logic functions only (colour math, harmonies, wheel mapping, store logic), never `.tsx` components. When you add a lib function, add a test.

## Workflow (git)

**Never commit or push to `main`.** All changes ship through a pull request: branch off `main`, commit, push the branch, open a PR. The only exception was the initial scaffold commit, made on the empty repository.

**Every PR links to a User Story** (a GitHub Issue opened before any code: what to do and the plan). Reference it from the PR body (`Part of #NNN` / `Closes #NNN`). Decisions taken along the way go in issue comments, never by overwriting the issue body. Ideas and deferred scope live as GitHub Issues, not in a markdown backlog.

Dependabot PRs are the one exception to the US rule.

## Product

Personal colour-picking tool. Spec: <https://claude.ai/artifact/1ZQmfpbz8xYtBwADiMXESz>. Key decisions:

- A **project** holds colour **tabs** (one tab = one palette) and one **moodboard**. Several projects, shown as a list. The moodboard references palettes live, it never copies them.
- **Wheel**: painter's RYB wheel in v1 (complements red–green, yellow–violet, blue–orange), drawn by remapping RYB angles to RGB hues. A model selector comes later.
- **Colours** are stored as sRGB + alpha; displayed at least as hex and RGB with alpha.
- **Image sources**: upload, paste, URL. URL images go through a server proxy (route handler) because of CORS, with SSRF guards, a size cap and a timeout.
- **Persistence**: IndexedDB, client-side, no accounts, plus export/import of a project file as backup.

## Architecture

Client-side app. The only server code is the image proxy route. All user data lives in IndexedDB.
