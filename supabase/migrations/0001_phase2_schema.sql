create extension if not exists pgcrypto;

create table if not exists public.agent_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  autonomy text not null default 'full_safe' check (autonomy = 'full_safe'),
  research_mode text not null default 'continuous' check (research_mode in ('continuous','scheduled','paused')),
  release_mode text not null default 'automatic' check (release_mode in ('automatic','manual')),
  max_daily_jobs int not null default 6 check (max_daily_jobs between 1 and 50),
  max_runtime_seconds int not null default 600 check (max_runtime_seconds between 30 and 1800),
  paused boolean not null default false,
  allowed_domains text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.knowledge_sources (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, url text, author text, published_at timestamptz, source_type text not null default 'user_provided',
  quality_score numeric(4,3) check (quality_score between 0 and 1), created_at timestamptz not null default now()
);
create table if not exists public.research_jobs (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  topic text not null, source_text text, source_url text, status text not null default 'queued' check (status in ('queued','processing','completed','failed','cancelled')),
  result_summary text, error_message text, created_at timestamptz not null default now(), started_at timestamptz, finished_at timestamptz
);
create index if not exists research_jobs_queue_idx on public.research_jobs(status, created_at);
create table if not exists public.research_notes (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid references public.research_jobs(id) on delete set null, source_url text, title text not null,
  note text not null, confidence numeric(4,3) check (confidence between 0 and 1), status text not null default 'pending_review' check (status in ('pending_review','approved','rejected')),
  created_at timestamptz not null default now()
);
create table if not exists public.memory_items (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  content text not null, source_note_id uuid references public.research_notes(id) on delete set null,
  trusted boolean not null default false, created_at timestamptz not null default now()
);
create table if not exists public.learning_runs (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  model_name text not null, dataset_version text, metrics jsonb not null default '{}', status text not null default 'completed', created_at timestamptz not null default now()
);
create table if not exists public.evaluation_suites (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, version text not null, definition jsonb not null default '{}', created_at timestamptz not null default now(), unique(user_id,name,version)
);
create table if not exists public.evaluation_results (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  suite_id uuid references public.evaluation_suites(id) on delete set null, model_version_id uuid,
  metrics jsonb not null default '{}', passed boolean not null default false, created_at timestamptz not null default now()
);
create table if not exists public.improvement_candidates (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  candidate_type text not null check (candidate_type in ('model_parameters','retrieval_config','learning_config','prompt_config')),
  payload jsonb not null default '{}', status text not null default 'proposed' check (status in ('proposed','testing','approved','rejected','promoted','rolled_back')),
  baseline_metrics jsonb not null default '{}', candidate_metrics jsonb not null default '{}', created_at timestamptz not null default now()
);
create table if not exists public.model_versions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  version text not null, metadata jsonb not null default '{}', artifact_path text, active boolean not null default false,
  created_at timestamptz not null default now(), unique(user_id,version)
);
alter table public.evaluation_results drop constraint if exists evaluation_results_model_version_id_fkey;
alter table public.evaluation_results add constraint evaluation_results_model_version_id_fkey foreign key(model_version_id) references public.model_versions(id) on delete set null;
create unique index if not exists one_active_model_per_user on public.model_versions(user_id) where active;
create table if not exists public.agent_events (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null, detail jsonb not null default '{}', outcome text not null default 'info', created_at timestamptz not null default now()
);
create table if not exists public.autonomy_usage (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  job_date date not null default current_date, jobs_used int not null default 0 check (jobs_used >= 0), runtime_seconds int not null default 0 check (runtime_seconds >= 0), updated_at timestamptz not null default now(), unique(user_id,job_date)
);

-- All user-owned tables are isolated by RLS. No anonymous access is granted.
do $$ declare t text; begin
  foreach t in array array['agent_settings','knowledge_sources','research_jobs','research_notes','memory_items','learning_runs','evaluation_suites','evaluation_results','improvement_candidates','model_versions','agent_events','autonomy_usage'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || '_owner_all', t);
  end loop;
end $$;
