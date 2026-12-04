import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

describe('Project Scaffolding Verification', () => {
  it('should have package.json with electron, react 19 and zustand', () => {
    const pkgPath = path.resolve(__dirname, '../package.json');
    expect(fs.existsSync(pkgPath)).toBe(true);
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    expect(pkg.dependencies.react).toBeDefined();
    expect(pkg.dependencies.zustand).toBeDefined();
    expect(pkg.devDependencies.electron).toBeDefined();
    expect(pkg.devDependencies['electron-vite']).toBeDefined();
  });

  it('should define obsidian design tokens in obsidian.css', () => {
    const cssPath = path.resolve(__dirname, '../src/platform/renderer/styles/obsidian.css');
    expect(fs.existsSync(cssPath)).toBe(true);
    const css = fs.readFileSync(cssPath, 'utf8');
    expect(css).toContain('--bg-base:');
    expect(css).toContain(':root[data-theme="light"]');
    expect(css).toContain('--bg-card:');
    expect(css).toContain('--accent-mint: #82e5b5');
  });

  it('should have electron.vite.config.ts with required aliases', () => {
    const configPath = path.resolve(__dirname, '../electron.vite.config.ts');
    expect(fs.existsSync(configPath)).toBe(true);
    const config = fs.readFileSync(configPath, 'utf8');
    expect(config).toContain('@shared');
    expect(config).toContain('@main');
    expect(config).toContain('@renderer');
    expect(config).toContain('@tools');
  });

  it('should have tsconfig files', () => {
    expect(fs.existsSync(path.resolve(__dirname, '../tsconfig.json'))).toBe(true);
    expect(fs.existsSync(path.resolve(__dirname, '../tsconfig.node.json'))).toBe(true);
    expect(fs.existsSync(path.resolve(__dirname, '../tsconfig.web.json'))).toBe(true);
  });

  it('should have index.html with root div', () => {
    const htmlPath = path.resolve(__dirname, '../src/renderer/index.html');
    expect(fs.existsSync(htmlPath)).toBe(true);
    const html = fs.readFileSync(htmlPath, 'utf8');
    expect(html).toContain('id="root"');
  });
});

