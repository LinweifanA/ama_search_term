import { NextResponse } from "next/server";

export async function GET() {
  try {
    return NextResponse.json({
      NEXT_PUBLIC_SUPABASE_URL: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
      DATABASE_URL: !!process.env.DATABASE_URL,
      NODE_ENV: process.env.NODE_ENV ?? null,
    });
  } catch (err) {
    return NextResponse.json({ error: (err instanceof Error) ? err.message : String(err) }, { status: 500 });
  }
}
