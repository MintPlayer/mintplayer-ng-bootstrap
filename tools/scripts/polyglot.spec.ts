import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../..');
const script = readFileSync(join(__dirname, 'polyglot.mjs'), 'utf8');

/** The compiler is downloaded, so what is downloaded must be pinned (#187). */
describe('polyglot.mjs', () => {
  it('pins one version, with a checksum for every platform', () => {
    expect(script).toMatch(/['"]\d+\.\d+\.\d+['"]/);
    expect((script.match(/[0-9a-f]{64}/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });

  it('builds every entry of the project file into a gitignored folder', () => {
    const config = readFileSync(join(root, 'libs/mintplayer-ui-core/pgconfig.json'), 'utf8');
    ['history', 'pan-zoom', 'flowchart', 'flowchart-layout', 'flowchart-mermaid', 'flowchart-export'].forEach((entry) => {
      expect(config).toContain(`${entry}/src/generated`);
      expect(existsSync(join(root, 'libs/mintplayer-ui-core/pg', entry))).toBe(true);
    });
  });
});
