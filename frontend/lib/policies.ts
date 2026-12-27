/**
 * The date both policy pages were last changed.
 *
 * Shown at the top of /privacy and /terms, and stored against each user who
 * accepts them. CHANGING IT ASKS EVERY SIGNED-IN USER TO ACCEPT AGAIN, so move
 * it for a change people should know about, not for a typo.
 */
export const POLICIES_VERSION = "2026-12-26";

export const POLICIES_UPDATED_LABEL = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
}).format(new Date(POLICIES_VERSION));

/** Keys in the Supabase user's metadata, written by lib/actions/policies.ts. */
export type PolicyMetadata = {
  policies_accepted_version?: string;
  policies_accepted_at?: string;
};

export function hasAcceptedPolicies(metadata: PolicyMetadata | undefined): boolean {
  return metadata?.policies_accepted_version === POLICIES_VERSION;
}
