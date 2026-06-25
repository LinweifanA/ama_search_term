import { createClient } from "@supabase/supabase-js";
import type { Pool } from "pg";

export type SearchTermVolumeRecord = {
  id?: number;
  country: string;
  search_term: string;
  search_term_normalized: string;
  search_month: string;
  search_volume: number;
  source_file_name: string | null;
  imported_at?: string;
};

let pgPool: Pool | null = null;

export function createSupabaseServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function createPgPool(): Promise<Pool> {
  if (pgPool) {
    return pgPool;
  }

  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("Missing DATABASE_URL environment variable.");
  }

  // Dynamically import `pg` at runtime so that environments which don't
  // include the native module during build won't fail at module resolution
  // time. This prevents the entire server bundle from crashing when `pg`
  // isn't available in the runtime bundler.
  const { Pool } = await import("pg");

  pgPool = new Pool({
    connectionString: databaseUrl,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  });

  return pgPool;
}
