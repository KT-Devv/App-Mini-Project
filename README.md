# StudySphere

A study collaboration app for university students: group chat rooms, live video study sessions, a shared resource library, personal file storage, friends, and an AI study assistant powered by Claude. Runs on the web and as an Android app.

## Features

| Area | What it does |
| --- | --- |
| **Chat rooms** | Realtime group chat with file and image sharing, `@mentions` (with notifications), voice-to-text, invite links, friend and email invites. |
| **Study sessions** | Start a video session now or schedule one. RSVP, live participant counts, share links, host can end the session. Video runs on Jitsi Meet. |
| **Resources** | Upload and browse notes and past papers by subject, with tags, search and download counts. |
| **My files** | Private file library. Share files into rooms or ask the assistant about them. |
| **AI assistant** | Streaming answers from Claude with subject focus, Markdown, and image/PDF/text attachments. Chats are saved on the device. |
| **Friends & notifications** | Friend requests, live notification bell, global search (`Ctrl/⌘ K`), light/dark/system theme. |

## Tech stack

- **React 19**, **TypeScript** (strict), **Vite 8**
- **Tailwind CSS v4** with accessible components built on **Radix UI**
- **React Router** for routing, **TanStack Query** for server state, **Zod** + **React Hook Form** for forms
- **Supabase**: Postgres with row-level security, Auth, Realtime, Storage and Edge Functions
- **Claude** (`claude-opus-5-5`) via the Anthropic SDK in a Supabase Edge Function
- **Capacitor 7** for the Android app
- **Vitest** + Testing Library, **ESLint** (flat config)

## Project layout

```
src/
  app/            providers, router, theme
  components/
    ui/           design-system primitives (button, dialog, tabs, …)
    layout/       app shell: sidebar, header, mobile bottom nav
    shared/       file drop zone, tag input
  features/       one folder per feature: api.ts (queries/mutations) + pages/components
    auth/ home/ chat/ sessions/ resources/ files/ friends/
    notifications/ assistant/ profile/ search/
  lib/            supabase client + generated types, storage, realtime, utils
supabase/
  functions/      ai-assistant (Claude), create-profile, voice-to-text
  migrations/     database schema (see DATABASE_SCHEMA.md)
android/          Capacitor Android project
```

## Getting started

Requires Node.js 20 or newer.

```bash
npm install
cp .env.example .env     # then fill in your Supabase URL and anon/publishable key
npm run dev              # http://localhost:8080
```

### Environment

| Variable | Where it lives | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `.env` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `.env` | Supabase anon/publishable key (safe in the browser) |
| `ANTHROPIC_API_KEY` | Supabase secret | Used only by the `ai-assistant` function |
| `OPENAI_API_KEY` | Supabase secret | Used only by the `voice-to-text` function (Whisper) |

Never put API keys in `.env` with a `VITE_` prefix: Vite bundles those into the app where anyone can read them.

### Database and functions

The schema lives in `supabase/migrations`: a baseline recreated from the August 2025 production backup, then the v2 fixes. To bring the old users and data back instead of starting empty, follow [supabase/RESTORE.md](supabase/RESTORE.md).

```bash
npx supabase link --project-ref <your-project-ref>
npx supabase db push                                   # creates the schema, storage bucket and realtime setup
npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
npx supabase functions deploy ai-assistant
npx supabase functions deploy create-profile voice-to-text
npm run db:types                                       # regenerate src/lib/database.types.ts after schema changes
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Typecheck and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (Vitest) |
| `npm run android` | Build, sync to Capacitor and open Android Studio |

## Deploying the web app

`npm run build` produces a static site in `dist/`. Host it on any static host (Vercel, Netlify, Cloudflare Pages, Supabase Storage). Configure the host to serve `index.html` for unknown paths so client-side routes such as `/chat/123` work on refresh, and add your site URL to **Supabase → Authentication → URL configuration** so sign-up confirmation and password-reset emails link back correctly.

## Android

```bash
npm run android
```

This builds the web app, copies it into `android/` and opens Android Studio, where you can run on a device or build a signed APK/AAB.

## Notes

- The assistant uses Claude Opus 5.5 with server-side fallbacks enabled, so a request declined by a safety classifier is retried on a fallback model. Messages are capped per request; add per-user rate limiting before a wide launch.
- Video uses the public `meet.jit.si` server, which limits embedded meetings. The session screen has an **Open in Jitsi** button for longer calls; for production, point `JITSI_DOMAIN` in `LiveSessionPage.tsx` at your own Jitsi server or a hosted provider.
- Resources uploaded with the old app stored only a placeholder path, so they show as “File unavailable”.
