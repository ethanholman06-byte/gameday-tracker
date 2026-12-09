import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

// Free Supabase projects pause after 7 days with no writes. Vercel calls this
// route once a day (see vercel.json), and it records a timestamp in the
// database so the project stays active through grading.
export const dynamic = "force-dynamic";

export async function GET() {
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "Supabase is not configured" }, { status: 500 });
  }
  const { data, error } = await supabase.rpc("keep_alive");
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, pinged_at: data });
}
