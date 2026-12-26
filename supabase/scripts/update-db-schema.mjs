/**
 * Refreshes the structure shown in /db-schema.html from the live database.
 *
 *   node supabase/scripts/update-db-schema.mjs
 *       Reads the linked Supabase project through the CLI, read-only.
 *       Needs `npx supabase login` and `npx supabase link` once.
 *
 *   node supabase/scripts/update-db-schema.mjs --from result.json
 *       No CLI access: run db-schema.sql in the Supabase SQL editor, save the
 *       result as JSON, and pass that file.
 *
 * It replaces only the "schema-data" block of the page. Two blocks are written
 * by hand, and this script lists what they still need:
 *   "schema-areas"  which area a table sits in, and what it is for
 *   "schema-links"  columns that work as a foreign key without being declared
 *
 * THE REPO IS PUBLIC. That is why exact row counts are reduced to a size band
 * here, and why the query does not ask which tables have RLS. Keep it that way.
 */
import { execFileSync, execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const page = join(root, "db-schema.html");

function readLive() {
  const args = [
    "-y", "supabase@3.2.0", "db", "query", "--remote", "--read-only",
    "--output-format", "json", "-f", "supabase/scripts/db-schema.sql",
  ];
  const opts = {
    cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
    timeout: 120_000, stdio: ["ignore", "pipe", "inherit"],
  };
  // npx is a .cmd file on Windows, which Node only starts through a shell.
  // Every argument is a constant above, so there is nothing to escape.
  return process.platform === "win32"
    ? execSync(["npx", ...args].join(" "), opts)
    : execFileSync("npx", args, opts);
}

/** Accepts the CLI's output, the SQL editor's export, or the bare value. */
function parseResult(text) {
  const start = text.search(/[[{]/);
  const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
  let value = JSON.parse(text.slice(start, end + 1));
  if (value.rows) value = value.rows;
  if (Array.isArray(value)) value = value[0];
  if (value?.schema) value = value.schema;
  if (typeof value === "string") value = JSON.parse(value);
  if (!Array.isArray(value?.tables) || !value.tables.length) {
    throw new Error("The result holds no tables. Is it the output of db-schema.sql?");
  }
  return value;
}

function sizeBand(rows) {
  if (rows == null) return undefined;
  if (rows === 0) return "empty";
  if (rows < 1_000) return "under 1K";
  if (rows < 10_000) return "1K+";
  if (rows < 100_000) return "10K+";
  if (rows < 1_000_000) return "100K+";
  return "1M+";
}

/** Drops nulls, falses and empty lists, so the page stays small and diffs stay readable. */
const compact = (o) =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => v != null && v !== false && !(Array.isArray(v) && !v.length)),
  );

const slim = (t) =>
  compact({
    name: t.name,
    kind: t.kind === "table" ? undefined : t.kind,
    size: sizeBand(t.rows),
    comment: t.comment,
    pk: t.pk,
    uniques: t.uniques,
    checks: t.checks,
    reads: t.reads,
    fks: t.fks?.map((f) => ({
      cols: f.cols,
      table: f.refSchema === "public" ? f.refTable : `${f.refSchema}.${f.refTable}`,
      refCols: f.refCols,
      onDelete: f.onDelete,
    })),
    columns: t.columns.map(compact),
  });

const block = (html, id) => {
  const m = html.match(new RegExp(`(<script type="application/json" id="${id}">\\n)([\\s\\S]*?)(\\n</script>)`));
  if (!m) throw new Error(`db-schema.html has no "${id}" block.`);
  return m;
};
const json = (v) => JSON.stringify(v).replace(/</g, "\\u003c");

const fromAt = process.argv.indexOf("--from");
if (fromAt > -1 && !process.argv[fromAt + 1]) throw new Error("--from needs a file.");
const live = parseResult(fromAt > -1 ? readFileSync(process.argv[fromAt + 1], "utf8") : readLive());

const html = readFileSync(page, "utf8").replace(/\r\n/g, "\n");
const [whole, open, oldText, close] = block(html, "schema-data");
const old = JSON.parse(oldText);
const tables = live.tables.map(slim).sort((a, b) => (a.name < b.name ? -1 : 1));
const enums = live.enums ?? {};

const before = new Map(old.tables.map((t) => [t.name, t]));
const after = new Map(tables.map((t) => [t.name, t]));
const lines = [];
const fresh = []; // columns that were not on the page before
for (const t of tables) {
  const was = before.get(t.name);
  if (!was) {
    lines.push(`+ ${t.name} (${t.columns.length} columns)`);
    fresh.push(...t.columns.map((c) => [t.name, c.name]));
    continue;
  }
  if (json(was) === json(t)) continue;
  const had = new Set(was.columns.map((c) => c.name));
  const has = new Set(t.columns.map((c) => c.name));
  const added = [...has].filter((c) => !had.has(c)).map((c) => `+${c}`);
  fresh.push(...added.map((c) => [t.name, c.slice(1)]));
  const gone = [...had].filter((c) => !has.has(c)).map((c) => `-${c}`);
  lines.push(`~ ${t.name} ${[...added, ...gone].join(" ") || "(keys, types, size or comment)"}`);
}
for (const name of before.keys()) if (!after.has(name)) lines.push(`- ${name}`);

if (lines.length || json(old.enums ?? {}) !== json(enums)) {
  // One table per line: a schema change then shows up as a one-line diff.
  const text = [
    `{"readAt":${json(new Date().toISOString().slice(0, 10))},`,
    `"enums":${json(enums)},`,
    `"tables":[`,
    tables.map(json).join(",\n"),
    `]}`,
  ].join("\n");
  writeFileSync(page, html.replace(whole, () => open + text + close));
  console.log(`db-schema.html updated: ${tables.length} tables and views.`);
  console.log(lines.join("\n"));
} else {
  console.log(`db-schema.html is already up to date (${tables.length} tables and views).`);
}

const placed = new Set(JSON.parse(block(html, "schema-areas")[2]).flatMap((a) => Object.keys(a.tables)));
const unplaced = tables.filter((t) => !placed.has(t.name)).map((t) => t.name);
const stale = [...placed].filter((name) => !after.has(name));
if (unplaced.length) {
  console.log(`\nAdd a line for these to "schema-areas" in db-schema.html:\n  ${unplaced.join("\n  ")}`);
}
if (stale.length) {
  console.log(`\nNo longer in the database, remove from "schema-areas":\n  ${stale.join("\n  ")}`);
}

const links = JSON.parse(block(html, "schema-links")[2]);
const listed = new Set(Object.entries(links).flatMap(([owner, users]) => [owner, ...users]));
const exists = new Set(tables.flatMap((t) => t.columns.map((c) => `${t.name}.${c.name}`)));
const declared = new Set(tables.flatMap((t) => (t.fks ?? []).flatMap((f) => f.cols.map((c) => `${t.name}.${c}`))));
// A new column named like one that already carries a link probably carries it too.
// "id" is every table's own key, so its name says nothing.
const linkNames = new Set([...listed, ...declared].map((x) => x.split(".")[1]).filter((c) => c !== "id"));
const likely = fresh
  .filter(([t, c]) => linkNames.has(c) && !listed.has(`${t}.${c}`) && !declared.has(`${t}.${c}`))
  .map((x) => x.join("."));
const broken = [...listed].filter((x) => !exists.has(x));
if (likely.length) {
  console.log(`\nThese may work as foreign keys. If so, add them to "schema-links":\n  ${likely.join("\n  ")}`);
}
if (broken.length) {
  console.log(`\nNo longer in the database, remove from "schema-links":\n  ${broken.join("\n  ")}`);
}
