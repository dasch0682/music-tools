import type { SettingDef, SettingValue } from '../settings/types';

/**
 * What the settings schema is made of: one line per registered setting with everything that
 * decides how a stored value is read. Compared with the committed snapshot of the current
 * schema version by the CI check (`schema.ci.test.ts`).
 */
export interface ManifestEntry {
  id: string;
  type: string;
  default: SettingValue;
  levels: string[];
  /** Allowed values of an enum or option list. */
  options?: SettingValue[];
  min?: number;
  max?: number;
}

export type Manifest = ManifestEntry[];

export function manifestOf(defs: readonly SettingDef[]): Manifest {
  return defs
    .map((d): ManifestEntry => {
      const levels = [...d.levels].sort();
      return {
        id: d.id,
        type: d.type,
        default: d.default,
        levels,
        ...(d.options && { options: d.options.map((o) => o.value) }),
        ...(d.min !== undefined && { min: d.min }),
        ...(d.max !== undefined && { max: d.max }),
      };
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** What changed from one version's manifest to the next. */
export interface ManifestDiff {
  added: string[];
  removed: string[];
  /** Same id, but type, levels, options, range or default differ. */
  reinterpreted: string[];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function diffManifests(before: Manifest, after: Manifest): ManifestDiff {
  const old = new Map(before.map((e) => [e.id, e]));
  const next = new Map(after.map((e) => [e.id, e]));
  return {
    added: after.filter((e) => !old.has(e.id)).map((e) => e.id),
    removed: before.filter((e) => !next.has(e.id)).map((e) => e.id),
    reinterpreted: after.filter((e) => old.has(e.id) && !same(old.get(e.id), e)).map((e) => e.id),
  };
}
