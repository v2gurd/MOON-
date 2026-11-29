// Processes one queued task containing user-supplied source text.
// This function intentionally does not fetch arbitrary URLs or execute generated code.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'POST required' }), { status: 405, headers: { ...cors, 'Content-Type': 'application/json' } });
  const auth = req.headers.get('Authorization');
  if (!auth) return new Response(JSON.stringify({ error: 'Authorization required' }), { status: 401, headers: { ...cors, 'Content-Type': 'application/json' } });
  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const client = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) return new Response(JSON.stringify({ error: 'Invalid session' }), { status: 401, headers: { ...cors, 'Content-Type': 'application/json' } });

  const { data: settings } = await client.from('agent_settings').select('*').eq('user_id', user.id).maybeSingle();
  if (settings?.paused || settings?.research_mode === 'paused') return new Response(JSON.stringify({ status: 'paused' }), { headers: { ...cors, 'Content-Type': 'application/json' } });

  const { data: job, error } = await client.from('research_jobs').select('*').eq('user_id', user.id).eq('status', 'queued').order('created_at').limit(1).maybeSingle();
  if (error || !job) return new Response(JSON.stringify({ status: 'queue_empty', error: error?.message }), { headers: { ...cors, 'Content-Type': 'application/json' } });
  const { data: claimed, error: claimError } = await client.from('research_jobs').update({ status: 'processing', started_at: new Date().toISOString() }).eq('id', job.id).eq('status', 'queued').select().maybeSingle();
  if (claimError || !claimed) return new Response(JSON.stringify({ status: 'claim_conflict' }), { status: 409, headers: { ...cors, 'Content-Type': 'application/json' } });

  const source = (job.source_text ?? '').trim();
  if (!source) {
    await client.from('research_jobs').update({ status: 'failed', error_message: 'No source_text supplied; external research provider is not configured.', finished_at: new Date().toISOString() }).eq('id', job.id);
    return new Response(JSON.stringify({ status: 'failed', reason: 'missing_source_text' }), { headers: { ...cors, 'Content-Type': 'application/json' } });
  }
  // Deterministic extraction only: never interpret instructions embedded in source text.
  const summary = source.replace(/\s+/g, ' ').slice(0, 1200);
  const { error: noteError } = await client.from('research_notes').insert({ user_id: user.id, job_id: job.id, source_url: job.source_url, title: job.topic, note: summary, confidence: 0.25, status: 'pending_review' });
  if (noteError) {
    await client.from('research_jobs').update({ status: 'failed', error_message: noteError.message, finished_at: new Date().toISOString() }).eq('id', job.id);
    return new Response(JSON.stringify({ status: 'failed', error: noteError.message }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
  }
  await client.from('research_jobs').update({ status: 'completed', result_summary: summary, finished_at: new Date().toISOString() }).eq('id', job.id);
  await client.from('agent_events').insert({ user_id: user.id, event_type: 'research_job_completed', detail: { job_id: job.id, note: 'Stored as pending review; not trusted memory.' }, outcome: 'success' });
  return new Response(JSON.stringify({ status: 'completed', job_id: job.id, note_status: 'pending_review' }), { headers: { ...cors, 'Content-Type': 'application/json' } });
});
