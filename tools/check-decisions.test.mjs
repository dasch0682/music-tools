import { describe, expect, it } from 'vitest';
import { findViolations, parseForbidden, splitSpec } from './check-decisions.mjs';

const spec = `# Spec
## 5. Cascade
- Set for all: app clears presets, tools, pieces.
## 13. Decisions
- **D1** Stack.
- **D3** Never clear pieces. Forbidden: \`clears[^.\\n]*\\bpieces\\b\`
- **D4** Wake lock. Forbidden: \`while a tool is active\`, \`setActive\`
`;

describe('check-decisions', () => {
  it('reads Forbidden patterns from §13 only', () => {
    const { decisions, rest } = splitSpec(spec);
    expect(rest).not.toContain('## 13.');
    expect(parseForbidden(decisions)).toEqual([
      { id: 'D3', pattern: 'clears[^.\\n]*\\bpieces\\b' },
      { id: 'D4', pattern: 'while a tool is active' },
      { id: 'D4', pattern: 'setActive' },
    ]);
  });

  it('reports contradicting wording with file and line, case-insensitive', () => {
    const { decisions, rest } = splitSpec(spec);
    const files = [
      { file: 'docs/SPEC.md', text: rest },
      { file: 'tickets/T14.md', text: 'ok\n- Screen wake lock While a tool is active' },
      { file: 'tickets/T06.md', text: 'Set for all clears lower levels, except piece values' },
    ];
    const v = findViolations(parseForbidden(decisions), files);
    expect(v.map((x) => [x.file, x.line, x.id])).toEqual([
      ['docs/SPEC.md', 3, 'D3'],
      ['tickets/T14.md', 2, 'D4'],
    ]);
  });
});
