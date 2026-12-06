#!/usr/bin/env node
// Checks that wording forbidden by SPEC §13 decisions does not appear in tickets/ or docs/SPEC.md.
// A §13 entry may end with: Forbidden: `regex`, `regex` (case-insensitive).
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Split SPEC.md into the §13 text and the rest. */
export function splitSpec(spec) {
  const start = spec.search(/^## 13\. /m);
  if (start < 0) return { decisions: '', rest: spec };
  const after = spec.slice(start + 1).search(/^## /m);
  const end = after < 0 ? spec.length : start + 1 + after;
  return { decisions: spec.slice(start, end), rest: spec.slice(0, start) + spec.slice(end) };
}

/** [{ id, pattern }] from `- **Dn** … Forbidden: `re`, `re`` lines. */
export function parseForbidden(decisions) {
  const rules = [];
  for (const line of decisions.split('\n')) {
    const id = /^- \*\*(D\d+)\*\*/.exec(line)?.[1];
    const forbidden = /Forbidden:\s*(.*)$/.exec(line)?.[1];
    if (!id || !forbidden) continue;
    for (const m of forbidden.matchAll(/`([^`]+)`/g)) rules.push({ id, pattern: m[1] });
  }
  return rules;
}

/** [{ file, line, id, pattern, text }] for each forbidden match. */
export function findViolations(rules, files) {
  const out = [];
  for (const { id, pattern } of rules) {
    const re = new RegExp(pattern, 'i');
    for (const { file, text } of files) {
      text.split('\n').forEach((t, i) => {
        if (re.test(t)) out.push({ file, line: i + 1, id, pattern, text: t.trim() });
      });
    }
  }
  return out;
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const specPath = join(root, 'docs/SPEC.md');
  const { decisions, rest } = splitSpec(readFileSync(specPath, 'utf8'));
  const files = [{ file: 'docs/SPEC.md', text: rest }];
  for (const f of readdirSync(join(root, 'tickets')).filter((f) => f.endsWith('.md'))) {
    const p = join(root, 'tickets', f);
    files.push({ file: relative(root, p), text: readFileSync(p, 'utf8') });
  }
  const rules = parseForbidden(decisions);
  const bad = findViolations(rules, files);
  for (const v of bad) console.error(`${v.file}:${v.line}: contradicts ${v.id} (/${v.pattern}/i): ${v.text}`);
  if (bad.length) process.exit(1);
  console.log(`check-decisions: ${rules.length} forbidden patterns, ${files.length} files, OK`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
