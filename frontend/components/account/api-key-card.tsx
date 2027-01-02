"use client";

import { useState, useTransition } from "react";
import { issueApiKey } from "@/lib/actions/api-keys";

interface Props {
  /** The live key's first characters ("fs_ab12"), or null if none yet. */
  prefix: string | null;
  createdAt: string | null;
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/**
 * The creator's key for the Flickstat viz API and MCP connector
 * (docs/VIZ_API_MCP_PLAN.md 3.5). One live key per account: making a new one
 * revokes the old. Only a hash is stored, so a new key is shown once, here.
 */
export function ApiKeyCard({ prefix, createdAt }: Props) {
  const [fresh, setFresh] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"key" | "url" | null>(null);
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);

  const make = () =>
    start(async () => {
      setError(null);
      setConfirming(false);
      const r = await issueApiKey();
      if (r.ok) setFresh(r.key);
      else setError(r.error);
    });

  const copy = async (what: "key" | "url", value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      /* The value is on screen to copy by hand. */
    }
  };

  const connector = fresh ? `https://api.flickstat.com/mcp/${fresh}` : null;
  const button =
    "shrink-0 rounded-lg border border-text-primary/[0.12] px-3.5 py-1.5 text-label-small text-text-primary/85 transition-colors hover:bg-text-primary/[0.05] disabled:opacity-50";

  return (
    <section aria-labelledby="api-key">
      <h2 id="api-key" className="mb-3 text-title-small text-text-primary">
        API and connector
      </h2>
      <div className="divide-y divide-text-primary/[0.06] rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018]">
        <div className="px-4 py-3.5">
          <p className="text-body-small text-text-primary/65">
            Get any Flickstat card as an image, in your posts or in Claude and ChatGPT. One key works for both.
          </p>
        </div>

        {fresh && connector ? (
          <div className="flex flex-col gap-3 px-4 py-3.5">
            <p className="text-label-small text-text-primary">Copy it now. It will not be shown again.</p>
            <Secret label="Your key" value={fresh} onCopy={() => copy("key", fresh)} copied={copied === "key"} />
            <Secret
              label="Connector URL (paste into Claude or ChatGPT)"
              value={connector}
              onCopy={() => copy("url", connector)}
              copied={copied === "url"}
            />
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-body-small text-text-primary/65">Key</p>
              <p className="truncate text-label-medium text-text-primary">
                {prefix ? `${prefix}… · made ${createdAt ? fmt(createdAt) : ""}` : "No key yet"}
              </p>
            </div>
            {prefix && !confirming ? (
              <button type="button" className={button} onClick={() => setConfirming(true)} disabled={pending}>
                New key
              </button>
            ) : (
              <button type="button" className={button} onClick={make} disabled={pending}>
                {pending ? "Making…" : prefix ? "Replace it" : "Get a key"}
              </button>
            )}
          </div>
        )}

        {confirming && !fresh && (
          <div className="px-4 py-3.5">
            <p className="text-body-small text-text-primary/65">
              Your current key and connector URL stop working at once.
            </p>
          </div>
        )}
        {error && (
          <div className="px-4 py-3.5">
            <p className="text-body-small text-red-700 dark:text-red-400">{error}</p>
          </div>
        )}
      </div>
    </section>
  );
}

function Secret({ label, value, onCopy, copied }: { label: string; value: string; onCopy: () => void; copied: boolean }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-body-small text-text-primary/65">{label}</p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md bg-text-primary/[0.05] px-2.5 py-1.5 text-stat-xs text-text-primary">
          {value}
        </code>
        <button
          type="button"
          onClick={onCopy}
          className="shrink-0 rounded-lg border border-text-primary/[0.12] px-3 py-1.5 text-label-small text-text-primary/85 transition-colors hover:bg-text-primary/[0.05]"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
