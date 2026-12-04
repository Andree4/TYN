import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = resolve(__dirname, '..');
function markdownFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? markdownFiles(path) : entry.name.endsWith('.md') ? [path] : [];
  });
}
const documents = [
  ...['README.md', 'architecture.md', 'design.md', 'gemini.md'].map((file) => join(root, file)),
  ...markdownFiles(join(root, 'docs')),
  join(root, 'src/modules/transcriptor/README.md')
];

describe('Documentation navigation', () => {
  it.each(documents)('resolves local links in %s', (file) => {
    expect(existsSync(file)).toBe(true);
    const content = readFileSync(file, 'utf8');
    for (const match of content.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const target = match[1];
      if (/^(?:[a-z]+:|#)/i.test(target)) continue;
      const localPath = decodeURIComponent(target.split('#')[0]);
      expect(existsSync(resolve(dirname(file), localPath)), `${file} → ${target}`).toBe(true);
    }
  });
});
