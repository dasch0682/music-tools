#!/usr/bin/env node
// Feedback loop guard (SPEC 14, D19): given the files a PR changes, says whether the loop may
// auto-merge it or whether it needs the owner. Usage: node tools/feedback-guard.mjs <file>...
// (or file names on stdin, one per line). Prints "owner merge" or "auto-merge ok"; exit 1 for owner merge.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Paths the loop never auto-merges. */
export const OWNER_PATTERNS = [
  /^docs\/SPEC\.md$/,
  /^AGENTS\.md$/,
  /^tickets\//,
  /^tools\/gen_tickets\.py$/,
  /^docs\/adr\//,
  /^src\/core\/[^/]+\/(index|types)\.ts$/, // src/core interfaces
  /^src\/core\/schema\//, // settings schema, versions, migrations
  /^\.github\//,
];

const clean = (f) => f.trim().replace(/\\/g, '/').replace(/^\.\//, '');

/** Files that force an owner merge. */
export const ownerFiles = (files) =>
  files.map(clean).filter((f) => f && OWNER_PATTERNS.some((p) => p.test(f)));

export const verdict = (files) => (ownerFiles(files).length > 0 ? 'owner merge' : 'auto-merge ok');

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  const files = args.length > 0 ? args : readFileSync(0, 'utf8').split('\n');
  const v = verdict(files);
  console.log(v);
  for (const f of ownerFiles(files)) console.log(`  ${f}`);
  process.exit(v === 'owner merge' ? 1 : 0);
}
