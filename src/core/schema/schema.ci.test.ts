import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { registerAppSettings } from '../../appSettings';
import { createAppToolRegistry } from '../../appTools';
import { createSettingsEngine, type SettingsApi } from '../settings';
import { diffManifests, manifestOf, type Manifest } from './manifest';
import { MIGRATIONS, migrateEntries } from './migrations';
import { prepareLoad } from './load';
import { SETTINGS_SCHEMA_VERSION } from './version';

/**
 * CI check of SPEC §13 D8 / T27: a setting that is added, renamed, removed or reinterpreted
 * must come with a settings schema version bump, a migration step, a registry snapshot and an
 * old sample file. When this test fails, follow the steps in `version.ts`.
 *
 * Save the snapshot of the current version with:
 *   UPDATE_SCHEMA_SNAPSHOT=1 npm test -- src/core/schema
 */
const DIR = join(import.meta.dirname);
const SNAPSHOTS = join(DIR, 'snapshots');
const SAMPLES = join(DIR, 'samples');
const FIX =
  'Bump SETTINGS_SCHEMA_VERSION in src/core/schema/version.ts, add a migration step in ' +
  'migrations.ts, save the snapshot (UPDATE_SCHEMA_SNAPSHOT=1 npm test -- src/core/schema) and ' +
  'add an old sample file in src/core/schema/samples/ (see the comment in version.ts).';

/** Every setting of the app, as `App.svelte` registers them (fixed quota: no device default). */
function liveSettings(): SettingsApi {
  const settings = createSettingsEngine();
  registerAppSettings(settings, createAppToolRegistry(), undefined);
  return settings;
}
const live = () => manifestOf(liveSettings().listDefs());

const snapshotPath = (v: number) => join(SNAPSHOTS, `v${v}.json`);
const readSnapshot = (v: number): Manifest =>
  JSON.parse(readFileSync(snapshotPath(v), 'utf8')) as Manifest;
const snapshotVersions = () =>
  readdirSync(SNAPSHOTS)
    .map((f) => /^v(\d+)\.json$/.exec(f)?.[1])
    .filter((v): v is string => v !== undefined)
    .map(Number)
    .sort((a, b) => a - b);

if (process.env.UPDATE_SCHEMA_SNAPSHOT === '1') {
  writeFileSync(snapshotPath(SETTINGS_SCHEMA_VERSION), JSON.stringify(live(), null, 2) + '\n');
}

describe('settings schema CI check', () => {
  it('the registry equals the snapshot of the current schema version', () => {
    let snapshot: Manifest;
    try {
      snapshot = readSnapshot(SETTINGS_SCHEMA_VERSION);
    } catch {
      throw new Error(`No snapshot for settings schema version ${SETTINGS_SCHEMA_VERSION}. ${FIX}`);
    }
    const diff = diffManifests(snapshot, live());
    const changed = diff.added.length + diff.removed.length + diff.reinterpreted.length;
    expect(
      changed,
      `Settings changed without a schema version bump: ${JSON.stringify(diff)}. ${FIX}`,
    ).toBe(0);
    expect(live()).toEqual(snapshot);
  });

  it('has snapshots for every version from 1 to the current one, and none beyond', () => {
    const expected = Array.from({ length: SETTINGS_SCHEMA_VERSION }, (_, i) => i + 1);
    expect(snapshotVersions()).toEqual(expected);
  });

  it('has one migration step per version, from 0 up to the current version', () => {
    expect(MIGRATIONS.map((s) => [s.from, s.to])).toEqual(
      Array.from({ length: SETTINGS_SCHEMA_VERSION }, (_, i) => [i, i + 1]),
    );
  });

  it('every change between two snapshots is listed in the migration step', () => {
    for (let v = 2; v <= SETTINGS_SCHEMA_VERSION; v++) {
      const step = MIGRATIONS.find((s) => s.from === v - 1);
      if (!step) throw new Error(`No migration step from ${v - 1}. ${FIX}`);
      const diff = diffManifests(readSnapshot(v - 1), readSnapshot(v));
      const renamedFrom = Object.keys(step.renamed ?? {});
      const renamedTo = Object.values(step.renamed ?? {});
      const msg = (what: string, ids: string[]) =>
        `Step ${step.from}->${step.to} does not list ${what}: ${ids.join(', ')}`;
      const unlistedRemoved = diff.removed.filter(
        (id) => !(step.removed ?? []).includes(id) && !renamedFrom.includes(id),
      );
      const unlistedAdded = diff.added.filter(
        (id) => !(step.added ?? []).includes(id) && !renamedTo.includes(id),
      );
      const unlistedChanged = diff.reinterpreted.filter(
        (id) => !(step.reinterpreted ?? []).includes(id),
      );
      expect(unlistedRemoved, msg('removed settings', unlistedRemoved)).toEqual([]);
      expect(unlistedAdded, msg('added settings', unlistedAdded)).toEqual([]);
      expect(unlistedChanged, msg('reinterpreted settings', unlistedChanged)).toEqual([]);
      // What a step lists must also be true.
      for (const id of step.removed ?? []) {
        expect(
          readSnapshot(v).some((e) => e.id === id),
          `${id} is not removed`,
        ).toBe(false);
      }
      for (const id of step.added ?? []) {
        expect(
          readSnapshot(v).some((e) => e.id === id),
          `${id} is not added`,
        ).toBe(true);
      }
    }
  });

  it('every migration step has an old sample file that loads through the migrations', () => {
    const files = readdirSync(SAMPLES).filter((f) => f.endsWith('.json'));
    for (const step of MIGRATIONS) {
      const sample = files.find((f) => f.startsWith(`v${step.from}-`));
      expect(
        sample,
        `No sample file samples/v${step.from}-*.json for step ${step.from}. ${FIX}`,
      ).toBeDefined();
      const doc = JSON.parse(readFileSync(join(SAMPLES, sample as string), 'utf8')) as {
        schemaVersion?: number;
        entries: unknown[];
        presets?: unknown[];
        expect?: { ids: string[] };
      };
      const entries = (doc.entries as { id: string; value: never }[]).map((e) => ({ ...e }));
      const migrated = migrateEntries(entries, doc.schemaVersion ?? 0);
      const settings = liveSettings();
      const prepared = prepareLoad(
        {
          schemaVersion: doc.schemaVersion ?? 0,
          entries: doc.entries,
          presets: doc.presets ?? [],
        },
        settings,
      );
      // Everything the sample names that still exists comes through, and nothing is unknown.
      expect(prepared.state.entries.length).toBeGreaterThan(0);
      expect(migrated.length).toBeGreaterThan(0);
      expect(prepared.notices.some((n) => n.kind === 'upgraded')).toBe(true);
      expect(prepared.notices.some((n) => n.kind === 'unknown-settings')).toBe(false);
      expect(prepared.notices.some((n) => n.kind === 'invalid-values')).toBe(false);
      expect(prepared.state.entries.map((e) => e.id).sort()).toEqual(
        [...(doc.expect?.ids ?? [])].sort(),
      );
    }
  });
});
