import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";

/** A client component that reaches a server-only module breaks its page at compilation, which neither the typecheck nor the unit tests
 * see. This walks what each « use client » file really imports, types erased as the compiler erases them. */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SERVER_ONLY = new Set([...builtinModules, "postgres", "server-only", "next/headers", "next/cache"]);

const isServerOnly = (specifier: string): boolean => specifier.startsWith("node:") || SERVER_ONLY.has(specifier);

const sourceFiles = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name);
  if (entry.isDirectory()) return sourceFiles(path);
  return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
});

function directive(path: string): string | undefined {
  const [first] = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest).statements;
  return first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression) ? first.expression.text : undefined;
}

function imports(path: string): string[] {
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.Preserve, isolatedModules: true },
  });
  return ts.preProcessFile(outputText, true, true).importedFiles.map(({ fileName }) => fileName);
}

/** The project file behind a specifier, or null for a package or a stylesheet. */
function resolveLocal(from: string, specifier: string): string | null {
  if (!specifier.startsWith(".") && !specifier.startsWith("@/")) return null;
  const base = specifier.startsWith("@/") ? join(ROOT, specifier.slice(2)) : resolve(dirname(from), specifier);
  const found = [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]
    .find((candidate) => existsSync(candidate) && statSync(candidate).isFile());
  assert.ok(found, `Import introuvable « ${specifier} » dans ${relative(ROOT, from)}`);
  return /\.tsx?$/.test(found) ? found : null;
}

test("client components never reach a server-only module", () => {
  const entries = ["app", "components", "lib"].flatMap((dir) => sourceFiles(join(ROOT, dir))).filter((path) => directive(path) === "use client");
  assert.ok(entries.length > 10);
  const chains = new Map<string, string[]>(entries.map((path) => [path, [path]]));
  const offences: string[] = [];
  // A Map visits the entries added while it is walked: a breadth-first search, giving the shortest chain.
  for (const [path, chain] of chains) {
    for (const specifier of imports(path)) {
      if (isServerOnly(specifier)) offences.push([...chain.map((step) => relative(ROOT, step)), specifier].join(" -> "));
      const next = resolveLocal(path, specifier);
      // Server actions reach the client as references only: their imports stay on the server.
      if (next && !chains.has(next) && directive(next) !== "use server") chains.set(next, [...chain, next]);
    }
  }
  assert.deepEqual(offences, []);
});
