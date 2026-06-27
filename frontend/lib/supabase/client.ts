import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing Supabase environment variables. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local"
  );
}

async function fetchWithRetry(
  input: RequestInfo | URL,
  init?: RequestInit,
  retries = 3,
  delay = 200
): Promise<Response> {
  try {
    const res = await fetch(input, init);
    if (!res.ok && (res.status === 429 || res.status >= 500) && retries > 0) {
      console.warn(`Supabase fetch failed with status ${res.status}. Retrying in ${delay}ms...`);
      await new Promise((resolve) => setTimeout(resolve, delay));
      return fetchWithRetry(input, init, retries - 1, delay * 2);
    }
    return res;
  } catch (error) {
    if (retries > 0) {
      console.warn(`Supabase fetch encountered network error (${error}). Retrying in ${delay}ms...`);
      await new Promise((resolve) => setTimeout(resolve, delay));
      return fetchWithRetry(input, init, retries - 1, delay * 2);
    }
    // Return a 502 response instead of throwing to prevent Next.js build workers from crashing.
    return new Response(
      JSON.stringify({ error: { message: `Fetch failed: ${error}` } }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    fetch: (url, options) => fetchWithRetry(url, { ...options, cache: "no-store" }),
  },
});
