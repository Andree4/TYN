import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? sources(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : []);
}
describe('Platform boundaries', () => {
  it('does not import module implementations or the app composition root', () => {
    for (const file of sources(resolve(__dirname, '../src/platform'))) {
      const text = readFileSync(file, 'utf8');
      for (const [, dependency] of text.matchAll(/(?:from\s*|import\s*\()\s*['"]([^'"]+)['"]/g)) {
        expect(dependency, file).not.toMatch(/(?:^|\/)modules\/transcriptor|(?:^|\/)app\//);
      }
    }
  });
  it('keeps the Electron entry point free of database, audio and IPC logic', () => {
    const entry = readFileSync(resolve(__dirname, '../src/main/index.ts'), 'utf8');
    expect(entry).not.toMatch(/DatabaseService|AudioCaptureService|ipcMain|ASRProvider/);
  });
});
