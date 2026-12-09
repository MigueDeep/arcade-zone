# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Arcade Vault (package name `arcade-zone`): an online platform to play games and compete for the highest score. UI and copy are in Spanish. Development follows spec-driven design: every feature has a numbered spec in `specs/` (`NN-nombre.md`) that is written with `/spec` (or `/nuevo-juego` for games) and implemented with `/spec-impl`. The README links the skills source (`npx skills@latest add Klerith/fernando-skills`).

### Routes (`app/`)

- `/` — landing (`lib/home-data.ts` holds its static content).
- `/juegos` — library; `/juegos/[id]` — game detail; `/juegos/[id]/jugar` — player (`GamePlayer`).
- `/salon` — Hall of Fame, real ranking per game from Supabase.
- `/acceso` — login/signup form (simulated session, see below).
- `/acerca` — about + contact form; `app/acerca/actions.ts` is a Server Action that sends email with Resend (`lib/contact.ts`, honeypot included).

### Games

Catalog lives in `lib/games.ts` (`GAMES`: bloque-buster, caida, serpentina, gloton, invasores, rocas, ranaria, duelo-pixel). Only some have a real engine; the rest use a random-score simulator inside `GamePlayer`. You can find them in JUEGOS.md

Real engines (registered in `ARENAS` in `components/game-player.tsx`): **rocas** (Asteroids, SPEC 05), **caida** (Tetris, SPEC 07), **bloque-buster** (Arkanoid, SPEC 08), **serpentina** (Snake, SPEC 09).

Architecture of a real game:

- `lib/<id>/engine.ts` — pure TypeScript engine, **no `document`, `window` or React**. Exports `createXEngine(input: ArenaInput): ArenaEngine` plus logical `WIDTH`/`HEIGHT`. It draws only the game itself; HUD, pause and game-over modal belong to `GamePlayer`. Extra data files sit next to it (`bloque-buster/levels.ts`, `serpentina/sprites.ts`).
- `lib/arena.ts` — contract between `GamePlayer` and engines (`ArenaStats`, `ArenaInput`, `ArenaEngine`, `ArenaProps`). Images are passed to engines by the component (`SheetGetter` pattern).
- `components/<id>-canvas.tsx` — `"use client"` canvas component (rAF loop, keyboard/pointer listeners, `dt` capped at 0.05). Copy the pattern from `components/rocas-canvas.tsx`.
- Adding a game = engine + canvas + one line in `ARENAS`. Source material for ports lives in `references/` (`started-games/`, `source-assets/`); don't edit it. Only exception: `references/games-suggestions-todo.md`, the To Do list kept by the `game-planner` agent.

### Scores & session

- Supabase backs the leaderboard: tables `games` and `scores`, RPC `leaderboard`. Clients: `lib/supabase/client.ts` (browser), `lib/supabase/server.ts` (server), generated types in `lib/supabase/database.types.ts`, queries in `lib/supabase/scores.ts` (`fetchGames`, `fetchLeaderboard`, `fetchPlayerBest`, `insertScore`).
- `proxy.ts` only refreshes Supabase session cookies; it does not protect routes.
- Scores are also kept locally in `localStorage` (`lib/saved-scores.ts`, key `av_scores`) as a fallback.
- The "session" is simulated: `components/session-provider.tsx` stores a name (max 10 chars, uppercase) in `localStorage` (`av_user`); guests are `INVITADO`. It is not Supabase Auth.
- `lib/scores.ts` has mock seeded scores (legacy, used by the simulator/mock data).

## Commands

- `npm run dev` — dev server (http://localhost:3000)
- `npm run build` / `npm start` — production build / serve
- `npm run lint` — ESLint (flat config, `eslint.config.mjs`)
- `npm run format` — Prettier (`.prettierrc.json`)

No test runner is configured.

## Environment variables

See `.env.example`. Server-only (never use the `NEXT_PUBLIC_` prefix): `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL`, `SUPABASE_DB_PASSWORD`. Public: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

## Skills, hooks and MCP

Project skills (`.claude/skills/`, mirrored in `.agents/skills/` for the spec skills):

- `/spec` — guided spec designer; asks questions, writes `specs/NN-*.md` from `template.md`.
- `/spec-impl` — implements an approved spec (e.g. `/spec-impl 09-juego-serpentina`).
- `/nuevo-juego` — designs the spec for integrating a new game (see its `checklist.md` for the engine/canvas/Supabase pattern). Run it before writing any game code; it only writes the spec.
- `/frontend-design` — use it for all UI/design work.

Agents (`.claude/agents/`):

- `game-planner` — decides which game fits the platform (new, or converting a simulated one to a real engine). Use it before `/nuevo-juego`. Keeps project memory of past suggestions in `.claude/agent-memory/game-planner/` and logs them in `references/games-suggestions-todo.md`.
- `game-jam` — takes a theme and invents a brand-new game; writes 3 full spec variants (A essential, B classic, C creative twist) plus a README in `specs/game-jam/<game-id>/`, all in `Borrador`. Writes no code.

Hook (`.claude/settings.json`): a `PostToolUse` hook on Write/Edit runs `.claude/hooks/format-lint.mjs` (Prettier, plus ESLint for JS/TS) on each file Claude touches.

MCP (`.mcp.json`): `supabase` server scoped to the project, for inspecting tables, migrations and advisors. Prefer migrations over ad-hoc schema changes.

Workflow: one spec per branch (`spec-NN-...`), merged by PR.

## Next.js version warning

Next.js 16.4.6 with React 19.3 and App Router (`app/`). This version has breaking changes from older Next.js. Before writing Next.js code, read the relevant guide in `node_modules/next/dist/docs/01-app/` (see AGENTS.md). Note that the middleware file is `proxy.ts` (exporting `proxy`).

`next.config.ts` enables non-default features that affect how code must be written:

- `cacheComponents: true` and `partialPrefetching: true` — Cache Components / PPR model; check the docs for the rules on dynamic data and caching.
- `experimental.agentFeedback: true`.
- Tailwind v4 is wired through Turbopack: a `*.css` rule uses `@tailwindcss/turbopack`. Styling is configured in CSS (`@import "tailwindcss"` and `@theme inline` in `app/globals.css`), not in a `tailwind.config` file. Game covers and the CRT canvas frame (`.game-canvas`, `.crt-screen`, `cover-*`) are plain classes in `globals.css`.

TypeScript is strict.
