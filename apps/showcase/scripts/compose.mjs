// Composes the five showcase apps into this one program.
//
// Each app is copied, unchanged in behaviour, into src/apps/<id>/ and its
// images into public/<id>/. One app is mounted at a time (src/showcase.ts),
// but all five compile into one program, so the copies differ from the
// originals in three ways, all mechanical:
//
//   - Every CSS class and @keyframes name gets the app's prefix (`.screen` ->
//     `.ember-screen`), in the stylesheets and in the TS string literals that
//     name them. The five apps share class names (`.app`, `.screen`, `.t-title`,
//     `.dot`, ...) with different rules, and stylesheets are global.
//   - Image paths get the app's folder (`art/x.png` -> `ember/art/x.png`).
//   - setTimeout / setInterval / requestAnimationFrame and their clear calls
//     go through the app's scope (src/scope.ts), which cancels them all when
//     the app is unloaded.
//   - Module state gets a reset: each class an app keeps as a module-level
//     singleton gains `__reset()` (its field initializers, and a parameterless
//     constructor's body, run again), each such module `__resetModule()` (its
//     `let`s re-initialized, its singletons reset), and src/apps/<id>/reset.ts
//     calls them all -- so a reloaded app starts as it does after a boot.
//
// The output is generated (gitignored); the originals stay the only source.
// Run: node scripts/compose.mjs  (the esp32 build runs it as its prebuild).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const appsDir = path.resolve(root, "..");
const require = createRequire(import.meta.url);
const ts = require("typescript");

// The switch order.
export const APPS = ["neon", "ember", "sonora", "wander", "nimbus"];

const outSrc = path.join(root, "src", "apps");
const outPublic = path.join(root, "public");
const report = [];

function walk(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (entry.isFile()) files.push(full);
  }
  return files.sort();
}

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
}

// Class names appear in selectors only: the text before each `{` that opens a
// rule (not a declaration block's values, where `.5` or `x.png` live).
function cssNames(cssFiles) {
  const classes = new Set();
  const keyframes = new Set();
  for (const file of cssFiles) {
    const css = stripComments(fs.readFileSync(file, "utf8"));
    for (const m of css.matchAll(/@keyframes\s+([A-Za-z_][\w-]*)/g)) keyframes.add(m[1]);
    for (const m of css.matchAll(/(^|[{}])([^{}@]*)\{/g)) {
      for (const c of m[2].matchAll(/\.([A-Za-z_][\w-]*)/g)) classes.add(c[1]);
    }
  }
  return { classes, keyframes };
}

function rewriteCss(css, id, { classes, keyframes }) {
  // Every `{` opens either a rule (its head is a selector list), an at-rule
  // block or a keyframe step; only selectors and @keyframes names change.
  let out = stripComments(css).replace(/([^{};]*)\{/g, (whole, head) => {
    if (/^\s*@keyframes/.test(head)) return head.replace(/(@keyframes\s+)([A-Za-z_][\w-]*)/, (_, k, n) => `${k}${id}-${n}`) + "{";
    if (/^\s*@/.test(head)) return whole;
    return head.replace(/\.([A-Za-z_][\w-]*)/g, (m, name) => (classes.has(name) ? `.${id}-${name}` : m)) + "{";
  });
  out = out.replace(/(animation(?:-name)?\s*:)([^;}]*)/g, (whole, prop, value) =>
    prop + value.replace(/[A-Za-z_][\w-]*/g, (word) => (keyframes.has(word) ? `${id}-${word}` : word)),
  );
  return out;
}

function publicDirs(app) {
  const dir = path.join(appsDir, app, "public");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
}

// Rewrites one string's text. A token is a whitespace-separated run; it is a
// class when the app's CSS declares it, or the stem of one when an
// interpolation follows it directly (`halo-${n}`, `score${sz}`).
function rewriteText(text, id, names, assetDirs, stemAtEnd, inClassAttribute) {
  const assetHead = text.match(/^([A-Za-z0-9_-]+)\//);
  if (assetHead && assetDirs.includes(assetHead[1])) return `${id}/${text}`;
  // Text ("Living room", "End of track") is left alone.
  const parts = text.split(/(\s+)/);
  const isClass = (token, k) =>
    names.classes.has(token) || (stemAtEnd && k === parts.length - 1 && /^[A-Za-z_][\w-]*$/.test(token) && [...names.classes].some((c) => c.startsWith(token) && c !== token));
  const tokens = parts.map((token, k) => [token, k]).filter(([token]) => token && !/^\s+$/.test(token));
  // Inside a `class` attribute every string is a class list, so the tokens
  // the app styles are prefixed and the rest (classes no rule names) stay.
  // Elsewhere a string is a class list when every word is shaped like a class
  // and one of them is a class the app styles (a list may also carry classes
  // no rule names, like `segment-now`).
  const classShaped = tokens.every(([token]) => /^[a-z][a-z0-9-]*$/.test(token)) && tokens.some(([token, k]) => isClass(token, k));
  if (tokens.length === 0 || (!inClassAttribute && !classShaped)) return text;
  for (const [token, k] of tokens) if (isClass(token, k)) parts[k] = `${id}-${token}`;
  return parts.join("");
}

const TIMER_CALLS = new Set(["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame"]);

function rewriteTs(source, file, id, names, assetDirs, scopePath) {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const edits = [];
  let scoped = false;
  const inClassAttribute = (node) => {
    for (let n = node.parent; n; n = n.parent) {
      if (ts.isJsxAttribute(n)) return ["class", "className"].includes(n.name.getText(sf));
      if (ts.isCallExpression(n) || ts.isFunctionLike(n) || ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) return false;
    }
    return false;
  };
  // A string rendered as an element's text (`{`${count} saved`}`) is copy, even
  // when its words are also class names.
  const inJsxText = (node) => {
    for (let n = node.parent; n; n = n.parent) {
      if (ts.isJsxAttribute(n) || ts.isFunctionLike(n)) return false;
      if (ts.isJsxExpression(n)) return ts.isJsxElement(n.parent) || ts.isJsxFragment(n.parent);
    }
    return false;
  };
  const literal = (node, start, end, text, quote, stemAtEnd) => {
    if (inJsxText(node)) return;
    const next = rewriteText(text, id, names, assetDirs, stemAtEnd, inClassAttribute(node));
    if (next === text) return;
    report.push(`${path.relative(appsDir, file)}: ${JSON.stringify(text)} -> ${JSON.stringify(next)}`);
    edits.push({ start, end, text: next, quote });
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && TIMER_CALLS.has(node.expression.text)) {
      const callee = node.expression;
      edits.push({ start: callee.getStart(sf), end: callee.end, text: `appScope.${callee.text}` });
      scoped = true;
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const start = node.getStart(sf) + 1;
      literal(node, start, node.end - 1, node.text, null, false);
    } else if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      const start = node.getStart(sf) + (ts.isTemplateHead(node) ? 1 : 1);
      const tailLen = ts.isTemplateTail(node) ? 1 : 2;
      literal(node, start, node.end - tailLen, node.text, null, !ts.isTemplateTail(node));
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  edits.sort((a, b) => b.start - a.start);
  let out = source;
  for (const e of edits) {
    const raw = out.slice(e.start, e.end);
    // Only rewrite plain text (no escapes) so positions stay exact.
    if (raw.includes("\\")) throw new Error(`escaped literal in ${file}: ${raw}`);
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
  }
  if (scoped) out = `import { ${id}Scope as appScope } from "${scopePath}";\n` + out;
  return out;
}

// The classes an app keeps as module-level singletons (and their bases): each
// must have no heritage, the framework's Store, or another class of the app.
// Everything else is rebuilt by mounting (components) or by its owner.
function resettableClasses(sources) {
  const declared = new Map();
  for (const [file, text] of sources) {
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    for (const st of sf.statements) {
      if (!ts.isClassDeclaration(st) || !st.name) continue;
      const base = st.heritageClauses?.find((h) => h.token === ts.SyntaxKind.ExtendsKeyword)?.types[0]?.expression.getText(sf) ?? null;
      declared.set(st.name.text, base);
    }
  }
  const resettable = (name, seen = new Set()) => {
    if (!declared.has(name) || seen.has(name)) return false;
    const base = declared.get(name);
    if (base === null || base === "Store") return true;
    seen.add(name);
    return resettable(base, seen);
  };
  // The classes kept as module-level singletons, and their bases.
  const ok = new Set();
  const keep = (name) => {
    if (ok.has(name)) return;
    ok.add(name);
    const base = declared.get(name);
    if (base && base !== "Store") keep(base);
  };
  for (const [file, text] of sources) {
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    for (const st of sf.statements) {
      if (!ts.isVariableStatement(st) || (st.declarationList.flags & ts.NodeFlags.Let) !== 0) continue;
      for (const decl of st.declarationList.declarations) {
        const init = decl.initializer;
        if (!init || !ts.isNewExpression(init) || !ts.isIdentifier(init.expression) || !declared.has(init.expression.text)) continue;
        if (!resettable(init.expression.text)) throw new Error(`${file}: singleton ${decl.name.getText(sf)} of ${init.expression.text} cannot be reset`);
        keep(init.expression.text);
      }
    }
  }
  return { ok, declared };
}

// Second pass over a rewritten module: the reset methods and function.
function addResets(source, file, classes) {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const edits = [];
  const moduleReset = [];
  for (const st of sf.statements) {
    if (ts.isVariableStatement(st)) {
      const isLet = (st.declarationList.flags & ts.NodeFlags.Let) !== 0;
      for (const decl of st.declarationList.declarations) {
        if (!decl.initializer || !ts.isIdentifier(decl.name)) continue;
        const init = decl.initializer;
        if (isLet) moduleReset.push(`  ${decl.name.text} = ${init.getText(sf)};`);
        else if (ts.isNewExpression(init) && ts.isIdentifier(init.expression) && classes.declared.has(init.expression.text)) {
          moduleReset.push(`  ${decl.name.text}.__reset();`);
        }
      }
    }
  }
  for (const st of sf.statements) {
    if (!ts.isClassDeclaration(st) || !st.name || !classes.ok.has(st.name.text)) continue;
    const body = [];
    const base = st.heritageClauses?.find((h) => h.token === ts.SyntaxKind.ExtendsKeyword)?.types[0]?.expression.getText(sf) ?? null;
    if (base !== null && base !== "Store") body.push("    super.__reset();");
    let ctor = null;
    for (const member of st.members) {
      if (ts.isConstructorDeclaration(member)) ctor = member;
      if (!ts.isPropertyDeclaration(member) || !member.initializer) continue;
      if (member.modifiers?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword)) continue;
      body.push(`    this.${member.name.getText(sf)} = ${member.initializer.getText(sf)};`);
      const ro = member.modifiers?.find((m) => m.kind === ts.SyntaxKind.ReadonlyKeyword);
      if (ro) edits.push({ start: ro.getStart(sf), end: ro.end + 1, text: "" });
    }
    if (ctor && ctor.parameters.length === 0 && ctor.body) {
      for (const stmt of ctor.body.statements) {
        if (ts.isExpressionStatement(stmt) && ts.isCallExpression(stmt.expression) && stmt.expression.expression.kind === ts.SyntaxKind.SuperKeyword) continue;
        body.push(`    ${stmt.getText(sf)}`);
      }
    }
    edits.push({ start: st.end - 1, end: st.end - 1, text: `\n  __reset() {\n${body.join("\n")}\n  }\n` });
  }
  edits.sort((a, b) => b.start - a.start);
  let out = source;
  for (const e of edits) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  if (moduleReset.length) out += `\nexport function __resetModule() {\n${moduleReset.join("\n")}\n}\n`;
  return { out, resets: moduleReset.length > 0 };
}

fs.rmSync(outSrc, { recursive: true, force: true });
fs.rmSync(outPublic, { recursive: true, force: true });

for (const id of APPS) {
  const src = path.join(appsDir, id, "src");
  const files = walk(src);
  const names = cssNames(files.filter((f) => f.endsWith(".css")));
  const assetDirs = publicDirs(id);
  const tsFiles = files.filter((f) => /\.tsx?$/.test(f) && path.relative(src, f) !== "index.tsx");
  const classes = resettableClasses(tsFiles.map((f) => [f, fs.readFileSync(f, "utf8")]));
  const resetModules = [];
  for (const file of files) {
    const rel = path.relative(src, file);
    if (rel === "index.tsx") continue;
    const dst = path.join(outSrc, id, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    const text = fs.readFileSync(file, "utf8");
    if (file.endsWith(".css")) fs.writeFileSync(dst, rewriteCss(text, id, names));
    else if (/\.tsx?$/.test(file)) {
      const scopePath = path.relative(path.dirname(dst), path.join(root, "src", "scope")).split(path.sep).join("/");
      const rewritten = rewriteTs(text, file, id, names, assetDirs, scopePath.startsWith(".") ? scopePath : `./${scopePath}`);
      const { out, resets } = addResets(rewritten, file, classes);
      if (resets) resetModules.push(rel.replace(/\.tsx?$/, ""));
      fs.writeFileSync(dst, out);
    }
    else fs.copyFileSync(file, dst);
  }
  resetModules.sort();
  const imports = resetModules.map((m, i) => `import { __resetModule as reset${i} } from "./${m.split(path.sep).join("/")}";`);
  const calls = resetModules.map((_, i) => `  reset${i}();`);
  fs.writeFileSync(
    path.join(outSrc, id, "reset.ts"),
    `// Generated by scripts/compose.mjs: every module state of ${id} back to its boot values.\n${imports.join("\n")}\n\nexport function resetApp() {\n${calls.join("\n")}\n}\n`,
  );
  const pub = path.join(appsDir, id, "public");
  if (fs.existsSync(pub)) fs.cpSync(pub, path.join(outPublic, id), { recursive: true });
}

fs.writeFileSync(path.join(root, "src", "apps", "rewrites.txt"), report.join("\n") + "\n");
process.stdout.write(`showcase: composed ${APPS.length} apps, ${report.length} string rewrites (src/apps/rewrites.txt)\n`);
