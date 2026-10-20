import { NextResponse, type NextRequest } from "next/server";
import { supabase } from "@/lib/supabase/client";

/**
 * Confirmed World Cup lineups for the pre-match card, which land about 90
 * minutes before kickoff.
 *
 * Served from here rather than read by the browser, for the same reason as
 * /api/wc/live: the browser no longer holds a Supabase key. The card polls
 * this until the lineups appear.
 */
export async function GET(request: NextRequest) {
  const matchNo = Number(request.nextUrl.searchParams.get("match_no"));
  if (!Number.isInteger(matchNo) || matchNo < 1 || matchNo > 104) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  const { data: m } = await supabase
    .from("wc_matches")
    .select("bsd_event_id")
    .eq("match_no", matchNo)
    .maybeSingle<{ bsd_event_id: number | null }>();

  const eid = m?.bsd_event_id ?? null;
  const rows =
    eid == null
      ? []
      : ((await supabase.rpc("get_wc_predict_lineup", { p_event_id: eid })).data ?? []);

  return NextResponse.json(rows, {
    headers: {
      "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60",
    },
  });
}
