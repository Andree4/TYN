import { describe, it, expect } from 'vitest';
import { PassThrough } from 'node:stream';
import { guardConsolePipes } from '../src/platform/main/logging';

describe('Desktop console pipes', () => {
  it('does not crash when the launcher closes stdout or stderr', () => {
    const stdout = new PassThrough(); const stderr = new PassThrough();
    const cleanup = guardConsolePipes([stdout, stderr]);
    expect(() => stdout.emit('error', Object.assign(new Error('broken pipe'), { code: 'EPIPE' }))).not.toThrow();
    expect(() => stderr.emit('error', Object.assign(new Error('closed'), { code: 'ERR_STREAM_DESTROYED' }))).not.toThrow();
    cleanup();
    expect(stdout.listenerCount('error')).toBe(0);
    expect(stderr.listenerCount('error')).toBe(0);
  });
});
