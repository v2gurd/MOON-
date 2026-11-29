# EHSAN AI — Phase 2 Starter

A GitHub-ready starter for a bounded autonomous learning agent. It is **not AGI**, does not rewrite or execute its own source code, and does not promise 24/7 execution by itself.

## Included
- Supabase schema for settings, research queue, knowledge, memory, evaluations, candidates, model versions, audit events and usage.
- Row Level Security policies scoped to the signed-in user.
- A Supabase Edge Function that claims and processes one queued research task using text supplied in the task. It does not crawl the web or call a paid AI API.
- Minimal React + Vite dashboard scaffold with the selected settings shown explicitly.

## Selected operating policy
- Autonomy: `full_safe`
- Research: `continuous` (requires a real scheduler to be configured)
- Release: `automatic` (only bounded configuration/model metadata candidates after evaluation; never production source code)

## Setup
1. Create a Supabase project.
2. Apply `supabase/migrations/0001_phase2_schema.sql` in the Supabase SQL editor or with the Supabase CLI.
3. Deploy the Edge Function with the Supabase CLI:
   `supabase functions deploy research-worker`
4. Configure the function secrets in Supabase. Never commit service-role keys.
5. Add `.env` values based on `.env.example`.
6. Install and run:
   `npm install && npm run dev`

## Important scheduling note
The worker is an endpoint, not a scheduler. To get continuous execution, configure Supabase Cron (or an external scheduler) to invoke the function using a server-side secret. Verify successful invocations in logs before displaying the agent as continuously active. Free-tier quotas and project pausing may interrupt schedules.

## Automatic promotion safeguards
The included schema supports candidate and version records, but this starter does not automatically execute generated code or alter database security. Promotion logic must compare evaluation results against a baseline and preserve rollback metadata before enabling any automatic promotion.

## GitHub upload from iPhone
Create a new repository on GitHub, extract this ZIP in the Files app, then upload the extracted files/folders using GitHub's web interface. Do not upload `.env` or any secret keys.
