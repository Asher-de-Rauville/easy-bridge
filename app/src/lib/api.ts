import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';

/** A refusal from the server, with a code the app can act on and a sentence for people. */
export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The server could not be reached (no connection, or the server is down). */
export class OfflineError extends Error {
  constructor() {
    super('Could not reach the server. Check your connection.');
    this.name = 'OfflineError';
  }
}

/** Calls one of the server functions in supabase/functions. */
export async function callFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new OfflineError();
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data as T;
  if (error instanceof FunctionsHttpError) {
    const res = error.context as Response;
    const info = await res.json().catch(() => ({} as { code?: string; message?: string }));
    throw new ApiError(info.code ?? 'server', info.message ?? 'Something went wrong. Please try again.', res.status);
  }
  throw new OfflineError();
}
