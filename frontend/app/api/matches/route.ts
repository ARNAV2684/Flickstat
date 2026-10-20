import { NextResponse, type NextRequest } from "next/server";
import { supabase } from "@/lib/supabase/client";

/**
 * One calendar month of fixtures for the /matches page.
 *
 * The calendar used to call `get_matches_by_month` from the browser, which
 * needed the Supabase URL and key in the page's JavaScript. It now asks this
 * route, so the read happens behind Vercel's firewall and the key stays on
 * the server.
 *
 * Inputs are checked before they reach the database: a real year and month,
 * and a competition code in the shape our codes take (`EPL`, `LALIGA`, `UCL`).
 * Anything else is a 400, not a query.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const yr = Number(params.get("yr"));
  const mo = Number(params.get("mo"));
  const comp = params.get("comp");

  if (
    !Number.isInteger(yr) || yr < 2000 || yr > 2100 ||
    !Number.isInteger(mo) || mo < 1 || mo > 12 ||
    (comp !== null && !/^[A-Z0-9_]{2,12}$/.test(comp))
  ) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("get_matches_by_month", {
    yr,
    mo,
    p_competition_code: comp,
  });

  if (error) {
    console.error("get_matches_by_month failed:", error.message);
    return NextResponse.json({ error: "unavailable" }, { status: 502 });
  }

  return NextResponse.json(data ?? [], {
    headers: {
      // Shared by every visitor looking at the same month. Ten minutes is
      // short enough for a result to appear soon after full time.
      "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1800",
    },
  });
}
