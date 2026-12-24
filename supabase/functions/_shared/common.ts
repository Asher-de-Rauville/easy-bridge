import { createClient, SupabaseClient, User } from 'npm:@supabase/supabase-js@2';

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

/** An error the app shows or handles: a short code and a sentence for people. */
export class Problem extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

function env(...names: string[]): string {
  for (const n of names) {
    const v = Deno.env.get(n);
    if (v) return v;
  }
  throw new Error(`Missing environment variable ${names[0]}`);
}

/** A client with full access. Only ever used inside these functions. */
export function admin(): SupabaseClient {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** The signed-in player making the request. */
export async function caller(req: Request, db: SupabaseClient): Promise<User> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) throw new Problem(401, 'signed-out', 'Please log in again.');
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new Problem(401, 'signed-out', 'Please log in again.');
  return data.user;
}

/** Wraps a handler with CORS, JSON parsing and error replies. */
export function serve(handler: (req: Request, body: Record<string, unknown>) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ code: 'method', message: 'Use POST.' }, 405);
    try {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      return await handler(req, body ?? {});
    } catch (e) {
      if (e instanceof Problem) return json({ code: e.code, message: e.message }, e.status);
      console.error(e);
      return json({ code: 'server', message: 'Something went wrong on the server. Please try again.' }, 500);
    }
  });
}
