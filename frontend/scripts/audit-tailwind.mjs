import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { __unstable__loadDesignSystem as loadDesignSystem } from "tailwindcss";
import { fileURLToPath, pathToFileURL } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = path.resolve(SCRIPT_DIR, "..");
const MD_OUT_PATH = path.join(SCRIPT_DIR, "audit-tailwind.md");
const JSON_OUT_PATH = path.join(SCRIPT_DIR, "audit-tailwind.json");

const SCAN_DIRS = ["app", "components", "lib"];
const VALID_EXTS = new Set([".js", ".jsx", ".ts", ".tsx"]);
const IGNORE_DIRS = new Set(["node_modules", ".next", ".git", "dist", "build"]);

const CLASS_HELPERS = new Set([
  "cn",
  "clsx",
  "classnames",
  "classNames",
  "cx",
  "twMerge",
  "twJoin",
]);
const VARIANT_HELPERS = new Set(["cva", "tv"]);

const TYPOGRAPHY_PROPS = new Map([
  ["font", "font"],
  ["font-family", "font-family"],
  ["font-size", "font-size"],
  ["font-weight", "font-weight"],
  ["line-height", "line-height"],
  ["letter-spacing", "letter-spacing"],
  ["font-style", "font-style"],
  ["font-variant-numeric", "font-variant-numeric"],
  ["font-stretch", "font-stretch"],
  ["text-transform", "text-transform"],
  ["-webkit-font-smoothing", "font-smoothing"],
  ["-moz-osx-font-smoothing", "font-smoothing"],
]);

function toPosix(p) {
  return p.split(path.sep).join("/");
}

// Compile each distinct candidate once with the project's Tailwind v4 theme.
const theme = fs.readFileSync(new URL(import.meta.resolve("tailwindcss/theme.css")), "utf8");
const globals = fs.readFileSync(path.join(FRONTEND_ROOT, "app/globals.css"), "utf8");
const animations = fs.readFileSync(path.join(FRONTEND_ROOT, "node_modules/tw-animate-css/dist/tw-animate.css"), "utf8");
const design = await loadDesignSystem(theme + "\n" + animations + "\n" + globals.replace(/^@import.*$/gm, ""));
const cache = new Map();
function classify(token) {
  if (!cache.has(token)) {
    const [css] = design.candidatesToCss([token]);
    const categories = new Set();
    for (const [, prop] of (css || "").matchAll(/^\s*([\w-]+):/gm)) {
      if (TYPOGRAPHY_PROPS.has(prop)) categories.add(TYPOGRAPHY_PROPS.get(prop));
    }
    cache.set(token, { recognized: !!css, typography: categories.size > 0, categories: [...categories] });
  }
  return cache.get(token);
}

function collectSourceFiles(dirPath, out) {
  if (!fs.existsSync(dirPath)) return;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  for (const entry of entries) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectSourceFiles(full, out);
    } else if (entry.isFile() && VALID_EXTS.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
}

function getDirectoryGroup(relPath) {
  const parts = relPath.split("/");
  if (parts[0] === "app") return "app";
  if (parts[0] === "lib") return "lib";
  if (parts[0] === "components") {
    return parts.length >= 3 ? "components/" + parts[1] : "components";
  }
  return parts[0];
}

function extractRawTokens(rawText, absContentStart, isStringLiteral) {
  const tokens = [];
  let i = 0;
  let bracketDepth = 0;
  let parenDepth = 0;
  let start = -1;

  function flush(endIdx) {
    if (start !== -1 && endIdx > start) {
      tokens.push({
        token: rawText.slice(start, endIdx),
        absStart: absContentStart + start,
      });
    }
    start = -1;
  }

  while (i < rawText.length) {
    const ch = rawText[i];
    if (bracketDepth === 0 && parenDepth === 0) {
      if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
        flush(i);
        i++;
        continue;
      }
      if (
        isStringLiteral &&
        ch === "\\" &&
        i + 1 < rawText.length &&
        (rawText[i + 1] === "n" || rawText[i + 1] === "r" || rawText[i + 1] === "t")
      ) {
        flush(i);
        i += 2;
        continue;
      }
    }
    if (start === -1) start = i;
    if (ch === "[") bracketDepth++;
    else if (ch === "]" && bracketDepth > 0) bracketDepth--;
    else if (ch === "(") parenDepth++;
    else if (ch === ")" && parenDepth > 0) parenDepth--;
    i++;
  }
  flush(rawText.length);
  return tokens;
}

function buildScopeMap(sourceFile) {
  const scopeMap = new WeakMap();

  function addBinding(scopeNode, name, init) {
    let map = scopeMap.get(scopeNode);
    if (!map) {
      map = new Map();
      scopeMap.set(scopeNode, map);
    }
    if (!map.has(name)) {
      map.set(name, init);
    }
  }

  function findEnclosingScope(node) {
    let cur = node.parent;
    while (cur) {
      if (
        ts.isSourceFile(cur) ||
        ts.isBlock(cur) ||
        ts.isModuleBlock(cur) ||
        ts.isCaseBlock(cur)
      ) {
        return cur;
      }
      cur = cur.parent;
    }
    return sourceFile;
  }

  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer
    ) {
      const scope = findEnclosingScope(node);
      addBinding(scope, node.name.text, node.initializer);
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return scopeMap;
}

function unwrapExpression(expr) {
  let cur = expr;
  while (cur) {
    if (
      ts.isParenthesizedExpression(cur) ||
      ts.isAsExpression(cur) ||
      ts.isSatisfiesExpression(cur) ||
      ts.isTypeAssertionExpression(cur) ||
      ts.isNonNullExpression(cur)
    ) {
      cur = cur.expression;
    } else {
      break;
    }
  }
  return cur;
}

function getPropertyNameText(nameNode) {
  if (ts.isIdentifier(nameNode) || ts.isStringLiteral(nameNode) || ts.isNumericLiteral(nameNode)) {
    return nameNode.text;
  }
  if (ts.isNoSubstitutionTemplateLiteral(nameNode)) {
    return nameNode.text;
  }
  return null;
}

function getCalleeName(callee) {
  const inner = unwrapExpression(callee);
  if (ts.isIdentifier(inner)) return inner.text;
  if (ts.isPropertyAccessExpression(inner)) return inner.name.text;
  return null;
}

export function scan(relPath, content) {
  const group = getDirectoryGroup(relPath);
  const filePath = relPath;
  const sourceFile = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true
  );
  const scopeMap = buildScopeMap(sourceFile);
  const rawTokens = [];
  const dynamicPatterns = [];
  const seenTokenKeys = new Set();
  const seenDynamicKeys = new Set();

  function addToken(token, absStart, pattern) {
    if (!token) return;
    const key = relPath + ":" + absStart + ":" + token;
    if (seenTokenKeys.has(key)) return;
    seenTokenKeys.add(key);
    const lc = sourceFile.getLineAndCharacterOfPosition(absStart);
    rawTokens.push({
      token,
      file: relPath,
      line: lc.line + 1,
      column: lc.character + 1,
      pattern,
      group,
    });
  }

  function addDynamic(node, kind, pattern) {
    const absStart = node.getStart(sourceFile);
    const key = relPath + ":" + absStart + ":" + kind;
    if (seenDynamicKeys.has(key)) return;
    seenDynamicKeys.add(key);
    const lc = sourceFile.getLineAndCharacterOfPosition(absStart);
    const snippet = content
      .slice(absStart, Math.min(node.getEnd(), absStart + 80))
      .replace(/\s+/g, " ")
      .trim();
    dynamicPatterns.push({
      file: relPath,
      line: lc.line + 1,
      column: lc.character + 1,
      kind,
      pattern,
      snippet,
      group,
    });
  }

  function resolveIdentifier(idNode) {
    let cur = idNode.parent;
    while (cur) {
      const map = scopeMap.get(cur);
      if (map && map.has(idNode.text)) {
        return map.get(idNode.text);
      }
      cur = cur.parent;
    }
    return null;
  }

  function inspectLiteralNode(node, pattern) {
    const start = node.getStart(sourceFile) + 1;
    const end = node.getEnd() - 1;
    if (end <= start) return;
    const raw = content.slice(start, end);
    const extracted = extractRawTokens(raw, start, ts.isStringLiteral(node));
    for (const item of extracted) {
      addToken(item.token, item.absStart, pattern);
    }
  }

  function inspectTemplateExpression(node, pattern, visited) {
    const headStart = node.head.getStart(sourceFile) + 1;
    const headEnd = node.head.getEnd() - 2;
    const headRaw = headEnd > headStart ? content.slice(headStart, headEnd) : "";
    const headJoined = headRaw.length > 0 && !/\s$/.test(headRaw);

    if (headRaw.length > 0) {
      const headTokens = extractRawTokens(headRaw, headStart, false);
      const limit = headJoined ? headTokens.length - 1 : headTokens.length;
      for (let i = 0; i < limit; i++) {
        addToken(headTokens[i].token, headTokens[i].absStart, pattern);
      }
      if (headJoined) {
        addDynamic(node, "template-interpolation", pattern);
      }
    }

    let joinedBefore = headJoined;
    for (const span of node.templateSpans) {
      const isTail = ts.isTemplateTail(span.literal);
      const litStart = span.literal.getStart(sourceFile) + 1;
      const litEnd = span.literal.getEnd() - (isTail ? 1 : 2);
      const litRaw = litEnd > litStart ? content.slice(litStart, litEnd) : "";
      const joinedLeft = litRaw.length > 0 && !/^\s/.test(litRaw);
      const joinedRight = !isTail && litRaw.length > 0 && !/\s$/.test(litRaw);

      if (joinedBefore || joinedLeft) {
        addDynamic(node, "template-interpolation", pattern);
      } else {
        inspectExpression(span.expression, pattern, "values", visited);
      }
      joinedBefore = joinedRight;

      if (litRaw.length > 0) {
        const litTokens = extractRawTokens(litRaw, litStart, false);
        const startIdx = joinedLeft ? 1 : 0;
        const endIdx = joinedRight ? litTokens.length - 1 : litTokens.length;
        for (let i = startIdx; i < endIdx; i++) {
          addToken(litTokens[i].token, litTokens[i].absStart, pattern);
        }
      }
    }
  }

  function inspectCvaConfig(configNode, pattern, visited) {
    const obj = unwrapExpression(configNode);
    if (!obj || !ts.isObjectLiteralExpression(obj)) {
      inspectExpression(configNode, pattern, "values", visited);
      return;
    }
    for (const prop of obj.properties) {
      if (!ts.isPropertyAssignment(prop)) {
        if (ts.isSpreadAssignment(prop)) {
          inspectExpression(prop.expression, pattern, "values", visited);
        }
        continue;
      }
      const key = getPropertyNameText(prop.name);
      if (key === "defaultVariants") continue;
      if (key === "base") {
        inspectExpression(prop.initializer, pattern, "values", visited);
      } else if (key === "variants" || key === "slots") {
        inspectExpression(prop.initializer, pattern, "values", visited);
      } else if (key === "compoundVariants" || key === "compoundSlots") {
        const arr = unwrapExpression(prop.initializer);
        if (arr && ts.isArrayLiteralExpression(arr)) {
          for (const item of arr.elements) {
            const entry = unwrapExpression(item);
            if (entry && ts.isObjectLiteralExpression(entry)) {
              for (const ep of entry.properties) {
                if (ts.isPropertyAssignment(ep)) {
                  const ek = getPropertyNameText(ep.name);
                  if (ek === "class" || ek === "className") {
                    inspectExpression(ep.initializer, pattern, "values", visited);
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  function inspectCallExpression(callNode, defaultPattern, visited) {
    const name = getCalleeName(callNode.expression);
    if (name && CLASS_HELPERS.has(name)) {
      for (const arg of callNode.arguments) {
        inspectExpression(arg, name, "keys", visited);
      }
      return;
    }
    if (name && VARIANT_HELPERS.has(name)) {
      if (name === "cva") {
        if (callNode.arguments[0]) {
          inspectExpression(callNode.arguments[0], "cva", "values", visited);
        }
        if (callNode.arguments[1]) {
          inspectCvaConfig(callNode.arguments[1], "cva-variants", visited);
        }
      } else {
        if (callNode.arguments[0]) {
          inspectCvaConfig(callNode.arguments[0], "tv-variants", visited);
        }
      }
      return;
    }
    if (name === "join" && ts.isPropertyAccessExpression(callNode.expression) &&
        callNode.arguments[0]?.text === " ") {
      let array = callNode.expression.expression;
      if (ts.isCallExpression(array) && ts.isPropertyAccessExpression(array.expression) &&
          array.expression.name.text === "filter") array = array.expression.expression;
      inspectExpression(array, "array-join", "values", visited);
      return;
    }
    addDynamic(callNode, "dynamic-call", defaultPattern);
  }

  function inspectExpression(expr, pattern, objectMode, visited) {
    const node = unwrapExpression(expr);
    if (!node || visited.has(node)) return;

    const nextVisited = new Set(visited);
    nextVisited.add(node);

    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      inspectLiteralNode(node, pattern);
      return;
    }

    if (ts.isTemplateExpression(node)) {
      inspectTemplateExpression(node, pattern === "jsx-className" ? "template" : pattern, nextVisited);
      return;
    }

    if (ts.isArrayLiteralExpression(node)) {
      for (const elem of node.elements) {
        if (ts.isSpreadElement(elem)) {
          inspectExpression(elem.expression, pattern, objectMode, nextVisited);
        } else {
          inspectExpression(elem, pattern, objectMode, nextVisited);
        }
      }
      return;
    }

    if (ts.isObjectLiteralExpression(node)) {
      for (const prop of node.properties) {
        if (ts.isSpreadAssignment(prop)) {
          inspectExpression(prop.expression, pattern, objectMode, nextVisited);
          continue;
        }
        if (objectMode === "keys") {
          if (ts.isPropertyAssignment(prop)) {
            if (ts.isComputedPropertyName(prop.name)) {
              inspectExpression(prop.name.expression, pattern, "values", nextVisited);
            } else if (
              ts.isStringLiteral(prop.name) ||
              ts.isNoSubstitutionTemplateLiteral(prop.name)
            ) {
              inspectLiteralNode(prop.name, pattern);
            } else if (ts.isIdentifier(prop.name)) {
              addToken(prop.name.text, prop.name.getStart(sourceFile), pattern);
            }
          } else if (ts.isShorthandPropertyAssignment(prop)) {
            addToken(prop.name.text, prop.name.getStart(sourceFile), pattern);
          }
        } else {
          if (ts.isPropertyAssignment(prop)) {
            inspectExpression(prop.initializer, pattern, "values", nextVisited);
          } else if (ts.isShorthandPropertyAssignment(prop)) {
            const resolved = resolveIdentifier(prop.name);
            if (resolved) {
              inspectExpression(resolved, "local-const", "values", nextVisited);
            }
          }
        }
      }
      return;
    }

    if (ts.isConditionalExpression(node)) {
      const condPattern = pattern === "jsx-className" ? "conditional" : pattern;
      inspectExpression(node.whenTrue, condPattern, objectMode, nextVisited);
      inspectExpression(node.whenFalse, condPattern, objectMode, nextVisited);
      return;
    }

    if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken.kind;
      if (
        op === ts.SyntaxKind.AmpersandAmpersandToken ||
        op === ts.SyntaxKind.BarBarToken ||
        op === ts.SyntaxKind.QuestionQuestionToken
      ) {
        const condPattern = pattern === "jsx-className" ? "conditional" : pattern;
        if (op !== ts.SyntaxKind.AmpersandAmpersandToken) {
          inspectExpression(node.left, condPattern, objectMode, nextVisited);
        }
        inspectExpression(node.right, condPattern, objectMode, nextVisited);
        return;
      }
      if (op === ts.SyntaxKind.PlusToken) {
        addDynamic(node, "string-concat", pattern);
        inspectExpression(node.left, pattern, objectMode, nextVisited);
        inspectExpression(node.right, pattern, objectMode, nextVisited);
        return;
      }
    }

    if (ts.isIdentifier(node)) {
      if (node.text === "undefined") return;
      const resolved = resolveIdentifier(node);
      if (resolved) {
        inspectExpression(resolved, "local-const", "values", nextVisited);
      } else {
        addDynamic(node, "unresolved-identifier", pattern);
      }
      return;
    }

    if (ts.isPropertyAccessExpression(node)) {
      const base = unwrapExpression(node.expression);
      if (base && ts.isIdentifier(base)) {
        const resolvedBase = resolveIdentifier(base);
        const target = resolvedBase ? unwrapExpression(resolvedBase) : null;
        if (target && ts.isObjectLiteralExpression(target)) {
          const propName = node.name.text;
          for (const prop of target.properties) {
            if (ts.isPropertyAssignment(prop) && getPropertyNameText(prop.name) === propName) {
              inspectExpression(prop.initializer, "class-map", "values", nextVisited);
              return;
            }
          }
        }
      }
      addDynamic(node, "unresolved-member", pattern);
      return;
    }

    if (ts.isElementAccessExpression(node)) {
      const base = unwrapExpression(node.expression);
      const target =
        base && ts.isIdentifier(base) ? unwrapExpression(resolveIdentifier(base)) : base;
      if (target && ts.isObjectLiteralExpression(target)) {
        const arg = unwrapExpression(node.argumentExpression);
        if (arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) {
          for (const prop of target.properties) {
            if (ts.isPropertyAssignment(prop) && getPropertyNameText(prop.name) === arg.text) {
              inspectExpression(prop.initializer, "class-map", "values", nextVisited);
              return;
            }
          }
        }
        inspectExpression(target, "class-map", "values", nextVisited);
        return;
      }
      if (target && ts.isArrayLiteralExpression(target)) {
        inspectExpression(target, "class-map", "values", nextVisited);
        return;
      }
      addDynamic(node, "dynamic-lookup", pattern);
      return;
    }

    if (ts.isCallExpression(node)) {
      inspectCallExpression(node, pattern, nextVisited);
      return;
    }

    if (ts.isTaggedTemplateExpression(node)) {
      const tagName = getCalleeName(node.tag);
      if (tagName && CLASS_HELPERS.has(tagName)) {
        inspectExpression(node.template, tagName, "values", nextVisited);
      } else {
        addDynamic(node, "dynamic-call", pattern);
      }
      return;
    }

    if (
      node.kind === ts.SyntaxKind.TrueKeyword ||
      node.kind === ts.SyntaxKind.FalseKeyword ||
      node.kind === ts.SyntaxKind.NullKeyword ||
      ts.isNumericLiteral(node)
    ) {
      return;
    }

    addDynamic(node, "dynamic-expression", pattern);
  }

  function visitAst(node) {
    if (ts.isJsxAttribute(node) && node.initializer) {
      const attrName = ts.isIdentifier(node.name) ? node.name.text : node.name.getText(sourceFile);
      if (
        attrName === "className" ||
        attrName === "class" ||
        /ClassName$/.test(attrName) ||
        /Class$/.test(attrName)
      ) {
        const pat = attrName === "className" || attrName === "class" ? "jsx-className" : "jsx-propClass";
        if (ts.isStringLiteral(node.initializer)) {
          inspectExpression(node.initializer, pat, "values", new Set());
        } else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) {
          inspectExpression(node.initializer.expression, pat, "values", new Set());
        }
      } else if (attrName === "classNames" || attrName === "classes") {
        if (ts.isJsxExpression(node.initializer) && node.initializer.expression) {
          inspectExpression(node.initializer.expression, "jsx-classNamesMap", "values", new Set());
        }
      }
    } else if (ts.isCallExpression(node)) {
      const name = getCalleeName(node.expression);
      if (name && (CLASS_HELPERS.has(name) || VARIANT_HELPERS.has(name))) {
        inspectCallExpression(node, name, new Set());
      }
    } else if (ts.isTaggedTemplateExpression(node)) {
      const name = getCalleeName(node.tag);
      if (name && CLASS_HELPERS.has(name)) {
        inspectExpression(node.template, name, "values", new Set());
      }
    } else if (ts.isPropertyAssignment(node) && /^(cls|class|className)$/.test(getPropertyNameText(node.name))) {
      inspectExpression(node.initializer, "class-property", "values", new Set());
    }

    // Exported class constants and helper returns may be used in other files.
    // Require a whole list of recognized utilities to avoid counting prose.
    if (ts.isStringLiteralLike(node) && (ts.isReturnStatement(node.parent) ||
        (ts.isVariableDeclaration(node.parent) && node.parent.parent.parent.modifiers?.some(
          modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)))) {
      const tokens = node.text.trim().split(/\s+/);
      if (tokens.some(t => t.includes("-")) && tokens.every(t => classify(t).recognized)) {
        inspectLiteralNode(node, "utility-list");
      }
    }
    ts.forEachChild(node, visitAst);
  }

  visitAst(sourceFile);
  return [
    ...rawTokens.map(row => ({ ...row, ...classify(row.token) })),
    ...dynamicPatterns.map(row => ({ ...row, dynamic: true })),
  ].sort((a, b) => a.line - b.line || a.column - b.column);
}

function readExistingStatuses(mdPath) {
  const statuses = new Map();
  if (!fs.existsSync(mdPath)) return statuses;
  const text = fs.readFileSync(mdPath, "utf8");
  const lines = text.split(/\r?\n/);

  for (const line of lines) {
    const m = line.match(/^\|\s*([^|]+?)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|$/);
    if (!m) continue;
    const dir = m[1].replace(/^`|`$/g, "").trim();
    const status = m[4].trim();
    if (!dir || dir === "Directory" || /^-+$/.test(dir) || dir === "Total") continue;
    if (status) statuses.set(dir, status);
  }
  return statuses;
}

function buildMarkdownReport(summaryRows, totalOccurrences, totalFiles, dynamicCount) {
  const lines = [
    "# Tailwind Typography Audit",
    "",
    "| Directory | Typography occurrences | Files affected | Status |",
    "| --- | ---: | ---: | --- |",
  ];

  for (const row of summaryRows) {
    lines.push(
      `| \`${row.directory}\` | ${row.typographyOccurrences} | ${row.filesAffected} | ${row.status} |`
    );
  }

  lines.push("");
  lines.push(`Total typography occurrences: ${totalOccurrences}`);
  lines.push(`Total files affected: ${totalFiles}`);
  lines.push(`Dynamic patterns flagged: ${dynamicCount}`);
  lines.push("");
  return lines.join("\n");
}

function main() {
  const files = [];
  for (const dir of SCAN_DIRS) collectSourceFiles(path.join(FRONTEND_ROOT, dir), files);
  const statuses = readExistingStatuses(MD_OUT_PATH);
  const groups = new Map();
  const counts = new Map();
  const occurrences = [];
  const dynamicPatterns = [];
  for (const file of files) {
    const rel = toPosix(path.relative(FRONTEND_ROOT, file));
    const directory = getDirectoryGroup(rel);
    if (!groups.has(directory)) groups.set(directory, {
      directory, typographyOccurrences: 0, filesAffected: 0,
      status: statuses.get(directory) || "Pending",
    });
    const group = groups.get(directory);
    const rows = scan(rel, fs.readFileSync(file, "utf8"));
    if (rows.some(row => row.typography)) group.filesAffected++;
    for (const row of rows) {
      if (row.dynamic) {
        dynamicPatterns.push(row);
        continue;
      }
      occurrences.push(row);
      if (row.typography) group.typographyOccurrences++;
      counts.set(row.token, (counts.get(row.token) || 0) + 1);
    }
  }
  const summary = [...groups.values()];
  const total = summary.reduce((sum, row) => sum + row.typographyOccurrences, 0);
  const affected = summary.reduce((sum, row) => sum + row.filesAffected, 0);
  // Tailwind's autocomplete catalog is finite. Arbitrary values and variants
  // are open-ended and are listed separately when encountered in source.
  const catalog = design.getClassList().map(([name]) => name).sort();
  fs.writeFileSync(path.join(SCRIPT_DIR, "tailwind-catalog.txt"), catalog.join("\n") + "\n");
  const report = buildMarkdownReport(summary, total, affected, dynamicPatterns.length);
  const inventory = [...counts.keys()].sort().map(token => ({
    token, count: counts.get(token), ...classify(token),
  }));
  const table = ["Occurrences\tType\tClass", ...inventory.map(row =>
    [row.count, row.typography ? "typography" : row.recognized ? "utility" : "unverified", row.token].join("\t")
  )];
  fs.writeFileSync(path.join(SCRIPT_DIR, "tailwind-classes.tsv"), table.join("\n") + "\n");
  fs.writeFileSync(JSON_OUT_PATH, JSON.stringify({ summary, inventory, occurrences, dynamicPatterns }));
  fs.writeFileSync(MD_OUT_PATH, report + `
Scanned ${files.length} source files across app, components and lib. Each static class counts once per source position, including conditional alternatives and project presets. Typography covers font properties, line height, letter spacing, case and numeric variants. Colors and alignment are excluded.

Edit the Status cells above and rerun \`npm run audit:tailwind\` from frontend to refresh counts. [Class inventory](tailwind-classes.tsv) lists ${inventory.length} distinct tokens. The local [Tailwind catalog](tailwind-catalog.txt) lists ${catalog.length} base candidates before variants and arbitrary values. Unverified tokens include custom CSS and markers. The local [JSON report](audit-tailwind.json) includes locations, JSX patterns and unresolved expressions for manual review.
`);
  process.stdout.write(report);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main();

