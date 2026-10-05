"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { searchPlayers, searchTeams } from "@/lib/queries/search";
import {
  SearchResultRow,
  playerRowItem,
  teamRowItem,
  type SearchRowItem,
} from "./search-result-row";

/**
 * Desktop search palette, opened from the header pill or Ctrl+K / ⌘K.
 *
 * Mounted only while open, so every open starts from an empty query and the
 * localStorage read below never runs on the server.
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
const RECENT_KEY = "fs-search-recent";
const RECENT_MAX = 6;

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

function readRecent(): SearchRowItem[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRecent(items: SearchRowItem[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(items));
  } catch {
    // Private mode / blocked storage — recents are a convenience only.
  }
}

export function SearchModal({ onClose }: { onClose: () => void }) {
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
  const [recent, setRecent] = useState<SearchRowItem[]>(readRecent);
  const [active, setActive] = useState({ key: "", index: 0 });

  const trimmed = query.trim();
  const searching = trimmed.length >= MIN_CHARS;
  const loading = searching && results.query !== trimmed;

  const source = searching ? [...results.teams, ...results.players] : recent;
  const items = tab === "all" ? source : source.filter((i) => i.kind === tab);

  // The highlight resets to the top whenever the list it points into changes,
  // without an effect: an index saved against an older list key is ignored.
  const listKey = `${tab}|${searching ? results.query : "recent"}|${items.length}`;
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
      const [players, teams] = await Promise.all([
        searchPlayers(q),
        searchTeams(q),
      ]);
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
    const next = [
      item,
      ...recent.filter((r) => !(r.kind === item.kind && r.id === item.id)),
    ].slice(0, RECENT_MAX);
    setRecent(next);
    writeRecent(next);
    onClose();
  }

  function clearRecent() {
    setRecent([]);
    writeRecent([]);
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

  const sectionLabel = searching ? null : recent.length > 0 ? "Recent" : null;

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
        className="flex flex-col w-[36rem] lg:w-[42rem] max-w-full h-[30rem] lg:h-[34rem] 2xl:h-[38rem] max-h-[calc(100dvh-14dvh)] overflow-hidden rounded-2xl border border-text-primary/[0.08] bg-bg-card shadow-2xl"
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
          {sectionLabel && (
            <div className="flex items-center justify-between px-5 pt-1 pb-2">
              <p className="text-[13px] font-semibold text-text-primary">
                {sectionLabel}
              </p>
              <button
                type="button"
                onClick={clearRecent}
                tabIndex={-1}
                className="text-[12px] text-text-muted hover:text-text-primary transition-colors"
              >
                Clear
              </button>
            </div>
          )}

          {items.map((item, i) => {
            const prev = items[i - 1];
            const showHeader =
              searching && tab === "all" && prev?.kind !== item.kind;
            return (
              <div key={`${item.kind}-${item.id}`}>
                {showHeader && (
                  <p
                    className={`px-5 pb-2 text-[13px] font-semibold text-text-primary ${i > 0 ? "pt-4" : "pt-1"}`}
                  >
                    {item.kind === "team" ? "Teams" : "Players"}
                  </p>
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
