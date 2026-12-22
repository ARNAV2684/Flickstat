import test from "node:test";
import assert from "node:assert/strict";
import { scan } from "./audit-tailwind.mjs";

test("counts source tokens once and separates typography, colors and dynamic classes", () => {
  const source = [
    'const unrelated = "text-9xl";',
    'const sizes = { sm: "text-xs", lg: "md:text-[22px]" } as const;',
    'const button = cva("font-bold", { variants: { size: { sm: "tracking-tight" } }, defaultVariants: { size: "sm" } });',
    '<div className={cn(sizes[size], active && "italic", {"leading-5": ok}, large ? "text-h1" : "text-white")}>',
    '  <span className="text-[#abc] flex text-sm text-sm" />',
    '  <i className={`uppercase text-${size} ${sizes.sm}`} />',
    '</div>',
  ].join("\n");
  const rows = scan("components/demo/test.tsx", source);
  assert.deepEqual(rows.filter(r => r.typography).map(r => r.token).sort(), [
    "text-xs", "md:text-[22px]", "font-bold", "tracking-tight", "italic", "leading-5",
    "text-h1", "text-sm", "text-sm", "uppercase",
  ].sort());
  assert.ok(rows.some(r => r.token === "flex" && r.line === 5));
  assert.ok(rows.some(r => r.dynamic && r.line === 6));
  assert.ok(!rows.some(r => ["text-", "sm", "text-9xl"].includes(r.token)));
});

test("tracks joined arrays and exported typography constants", () => {
  const rows = scan("app/example.jsx", `
    export const TITLE = "font-body text-title-large";
    <span className={["text-red-500", active && "font-medium"].filter(Boolean).join(" ")} />
  `);
  assert.deepEqual(rows.filter(r => r.typography).map(r => r.token),
    ["font-body", "text-title-large", "font-medium"]);
});
