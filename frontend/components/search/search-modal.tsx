"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { SearchResult, TeamSearchResult } from "@/lib/queries/search";
import {
  SearchResultRow,
  playerRowItem,
  teamRowItem,
  type SearchRowItem,
} from "./search-result-row";
import {
  RECENT_MAX,
  clearRecent as clearStoredRecent,
  getRecentCache,
  peekRecentCache,
  saveRecent,
  setRecentState,
} from "./recent-searches";

/**
 * Desktop search palette, opened from the header pill or Ctrl+K / ⌘K.
 *
 * Mounted only while open, so every open starts from an empty query. The
 * recents are NOT loaded per open: the header pill starts the page's one
 * shared load when it mounts (getRecentCache), so the list is usually ready
 * on the first frame instead of after a server round trip.
 *
 * Empty query shows "Recent" (this user's own picks — localStorage when
 * signed out, the search_recents table when signed in; see
 * recent-searches.ts) above "Suggested" (the curated list from
 * lib/constants/search-suggestions.ts, minus anything already in Recent).
 *
 * FIXED HEIGHT ON PURPOSE: the panel is sized in rem per breakpoint (capped by
 * the viewport) and the list scrolls inside it, so the box does not jump as
 * results arrive, filter or empty out.
 *
 * Data comes from the same anon-readable `search_players` / `search_teams`
 * RPCs as the /search page, called from the browser — both return nothing
 * below three characters, so that is the threshold here too.
 */

const MIN_CHARS = 3;
const DEBOUNCE_MS = 250;

type Tab = "all" | "team" | "player";
const TABS: { id: Tab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "team", label: "Teams" },
  { id: "player", label: "Players" },
];

interface Results {
  query: string;
  players: SearchRowItem[];
  teams: SearchRowItem[];
}

type Section = "recent" | "suggested" | "team" | "player";
const SECTION_LABEL: Record<Section, string> = {
  recent: "Recent",
  suggested: "Suggested",
  team: "Teams",
  player: "Players",
};

interface Entry {
  item: SearchRowItem;
  section: Section;
}

const sameItem = (a: SearchRowItem, b: SearchRowItem) =>
  a.kind === b.kind && a.id === b.id;

export function SearchModal({
  onClose,
  suggestions,
}: {
  onClose: () => void;
  /** Curated empty-state rows, resolved and cached on the server. */
  suggestions: SearchRowItem[];
}) {
  const router = useRouter();
  const labelId = useId();
  const listId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seqRef = useRef(0);

  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [results, setResults] = useState<Results>({
    query: "",
    players: [],
    teams: [],
  });
  // If the pill's shared load has already settled (the usual case), render it
  // on the first frame. PEEK only: starting the load here would call a server
  // action during render, which updates the router mid-render (React's
  // "setState in render" error). The effect below starts or awaits it.
  const [recent, setRecent] = useState<SearchRowItem[]>(
    () => peekRecentCache()?.value?.items ?? [],
  );
  const [active, setActive] = useState({ key: "", index: 0 });

  const trimmed = query.trim();
  const searching = trimmed.length >= MIN_CHARS;
  const loading = searching && results.query !== trimmed;

  const source: Entry[] = searching
    ? [
        ...results.teams.map((item) => ({ item, section: "team" as const })),
        ...results.players.map((item) => ({ item, section: "player" as const })),
      ]
    : [
        ...recent.map((item) => ({ item, section: "recent" as const })),
        ...suggestions
          .filter((s) => !recent.some((r) => sameItem(r, s)))
          .map((item) => ({ item, section: "suggested" as const })),
      ];
  const entries =
    tab === "all" ? source : source.filter((e) => e.item.kind === tab);
  const items = entries.map((e) => e.item);

  // The highlight resets to the top whenever the list it points into changes,
  // without an effect: an index saved against an older list key is ignored.
  const listKey = `${tab}|${searching ? results.query : "idle"}|${items.length}`;
  const activeIndex =
    active.key === listKey ? Math.min(active.index, items.length - 1) : 0;
  const setActiveIndex = (index: number) => setActive({ key: listKey, index });

  // Focus in, scroll lock, focus back to the trigger on close.
  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null;
    const { overflow, paddingRight } = document.body.style;
    const gutter = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (gutter > 0) document.body.style.paddingRight = `${gutter}px`;
    inputRef.current?.focus();

    return () => {
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      if (timerRef.current) clearTimeout(timerRef.current);
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);

  // Not settled when the palette opened (still in flight, or never started,
  // e.g. after Fast Refresh reset the module): start or await it here, in an
  // effect, never during render.
  useEffect(() => {
    const cache = getRecentCache();
    if (cache.value) return;
    let live = true;
    void cache.promise.then((s) => {
      if (live) setRecent(s.items);
    });
    return () => {
      live = false;
    };
  }, []);

  // Keep the keyboard highlight in view.
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function onQueryChange(value: string) {
    setQuery(value);
    if (timerRef.current) clearTimeout(timerRef.current);
    const q = value.trim();
    if (q.length < MIN_CHARS) return;

    timerRef.current = setTimeout(async () => {
      const seq = ++seqRef.current;
      const { players, teams } = await fetchSearch(q);
      // A slower, older request must not overwrite a newer one.
      if (seq !== seqRef.current) return;
      setResults({
        query: q,
        players: players.map((p) => playerRowItem({ ...p, source: "epl" })),
        teams: teams.map(teamRowItem),
      });
    }, DEBOUNCE_MS);
  }

  function select(item: SearchRowItem) {
    const next = [item, ...recent.filter((r) => !sameItem(r, item))].slice(
      0,
      RECENT_MAX,
    );
    setRecent(next);
    // Fire and forget: the modal unmounts on navigation, the write finishes.
    // Who owns the recents (user id, or null for localStorage). Awaited so a
    // pick made before the load settles still lands in the right store.
    void getRecentCache().promise.then(({ owner: id }) => {
      setRecentState({ owner: id, items: next });
      return saveRecent(id, item, next);
    });
    onClose();
  }

  function clearRecent() {
    setRecent([]);
    void getRecentCache().promise.then(({ owner: id }) => {
      setRecentState({ owner: id, items: [] });
      return clearStoredRecent(id);
    });
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown" && items.length > 0) {
      e.preventDefault();
      setActiveIndex((activeIndex + 1) % items.length);
    } else if (e.key === "ArrowUp" && items.length > 0) {
      e.preventDefault();
      setActiveIndex((activeIndex - 1 + items.length) % items.length);
    } else if (
      e.key === "Enter" &&
      e.target === inputRef.current &&
      items[activeIndex]
    ) {
      e.preventDefault();
      const item = items[activeIndex];
      select(item);
      router.push(item.href);
    } else if (e.key === "Tab") {
      // Trap focus: the input and the tab chips are the only tab stops.
      const focusables = dialogRef.current?.querySelectorAll<HTMLElement>(
        "input, button:not([disabled])",
      );
      if (!focusables || focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  // Search results only need Teams/Players headers on the mixed "All" tab;
  // the idle list always labels Recent vs Suggested.
  const showHeaders = !searching || tab === "all";

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[10dvh] bg-black/60 backdrop-blur-sm animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        onKeyDown={onKeyDown}
        className="flex flex-col w-[36rem] lg:w-[42rem] max-w-full h-[30rem] lg:h-[34rem] 2xl:h-[38rem] max-h-[calc(100dvh-14dvh)] overflow-hidden rounded-2xl border border-text-primary/[0.08] bg-bg-card dark:bg-greys-800 shadow-2xl"
      >
        <h2 id={labelId} className="sr-only">
          Search FlickStat
        </h2>

        {/* Input */}
        <div className="flex items-center gap-3 px-5 h-15 shrink-0 border-b border-text-primary/[0.08]">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0 text-text-secondary"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search teams and players"
            aria-label="Search teams and players"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={
              items[activeIndex] ? `${listId}-${activeIndex}` : undefined
            }
            autoComplete="off"
            spellCheck={false}
            className="flex-1 min-w-0 bg-transparent text-[17px] text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          {loading && (
            <span
              className="w-4 h-4 shrink-0 rounded-full border-2 border-text-muted/30 border-t-text-secondary animate-spin"
              aria-label="Searching"
            />
          )}
          {/* <kbd className="shrink-0 rounded-md border border-text-primary/[0.12] bg-text-primary/[0.06] px-1.5 py-1 font-mono text-[11px] leading-none text-text-secondary">
            Esc
          </kbd> */}
        </div>

        {/* Filter chips */}
        <div className="flex items-center gap-2 px-5 py-2 shrink-0 border-b border-text-primary/[0.08]">
          {TABS.map((t) => {
            const selected = t.id === tab;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  inputRef.current?.focus();
                }}
                aria-pressed={selected}
                className={`px-4 py-1.5 rounded-full text-[12px] font-semibold transition-colors ${
                  selected
                    ? "bg-text-primary text-bg-primary"
                    : "bg-text-primary/[0.06] text-text-secondary hover:bg-text-primary/[0.1] hover:text-text-primary"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Results — the only part that scrolls */}
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Results"
          className="flex-1 min-h-0 overflow-y-auto py-2"
        >
          {entries.map(({ item, section }, i) => {
            const showHeader =
              showHeaders && entries[i - 1]?.section !== section;
            return (
              <div key={`${section}-${item.kind}-${item.id}`}>
                {showHeader && (
                  <div
                    className={`flex items-center justify-between px-5 pb-2 ${i > 0 ? "pt-4" : "pt-1"}`}
                  >
                    <p className="text-[13px] font-semibold text-text-primary">
                      {SECTION_LABEL[section]}
                    </p>
                    {section === "recent" && (
                      <button
                        type="button"
                        onClick={clearRecent}
                        tabIndex={-1}
                        className="text-[12px] text-text-muted hover:text-text-primary transition-colors"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}
                <div id={`${listId}-${i}`} data-index={i}>
                  <SearchResultRow
                    item={item}
                    active={i === activeIndex}
                    onSelect={select}
                    onHover={() => i !== activeIndex && setActiveIndex(i)}
                  />
                </div>
              </div>
            );
          })}

          {items.length === 0 && (
            <EmptyState
              message={
                searching
                  ? loading
                    ? "Searching…"
                    : `No ${tab === "all" ? "results" : tab === "team" ? "teams" : "players"} for “${trimmed}”`
                  : trimmed.length > 0
                    ? `Type at least ${MIN_CHARS} characters`
                    : "Search Premier League clubs and players by name"
              }
            />
          )}
        </div>

        {/* Keyboard hints */}
        {/* <div className="flex items-center gap-4 px-5 h-10 shrink-0 border-t border-text-primary/[0.08] text-[12px] text-text-muted">
          <Hint keys={["↑", "↓"]} label="navigate" />
          <Hint keys={["↵"]} label="open" />
          <Hint keys={["Esc"]} label="close" />
        </div> */}
      </div>
    </div>,
    document.body,
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <p className="h-full flex items-center justify-center px-8 text-center text-sm text-text-muted">
      {message}
    </p>
  );
}

function Hint({ keys, label }: { keys: string[]; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      {keys.map((k) => (
        <kbd
          key={k}
          className="min-w-5 rounded border border-text-primary/[0.12] bg-text-primary/[0.04] px-1 py-0.5 text-center font-mono text-[11px] leading-none text-text-secondary"
        >
          {k}
        </kbd>
      ))}
      {label}
    </span>
  );
}

/**
 * Search through our own server, never Supabase from the browser: calling the
 * RPCs from here meant shipping the database URL and key in this bundle. See
 * app/api/search/route.ts. A failed request reads as no results, which is how
 * the RPC errors were already treated.
 */
async function fetchSearch(
  q: string,
): Promise<{ players: SearchResult[]; teams: TeamSearchResult[] }> {
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
    if (!res.ok) return { players: [], teams: [] };
    return (await res.json()) as {
      players: SearchResult[];
      teams: TeamSearchResult[];
    };
  } catch {
    return { players: [], teams: [] };
  }
}
