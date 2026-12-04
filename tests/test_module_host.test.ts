import { describe, it, expect, vi } from 'vitest';
import type { ModuleRegistration, DesktopModule } from '../src/platform/contracts/module';
import { ModuleHost } from '../src/platform/main/modules/module-host';

const context = { dataRoot: ':memory:', broadcast: vi.fn() };
function registration(load: ModuleRegistration['load']): ModuleRegistration {
  return { manifest: { id: 'example', name: 'Example', description: '', icon: 'Box', status: 'beta', category: 'system' },
    invokeChannels: ['example:read'], load };
}
function instance(): DesktopModule {
  return { handlers: { 'example:read': (_event, value) => value }, dispose: vi.fn(async () => {}) };
}
describe('Module lifecycle', () => {
  it('registers metadata without importing or starting the backend', () => {
    const load = vi.fn(async () => instance()); const host = new ModuleHost(context);
    host.register(registration(load));
    expect(host.list()).toEqual([{ id: 'example', status: 'inactive' }]);
    expect(load).not.toHaveBeenCalled();
  });
  it('shares one activation across concurrent requests', async () => {
    const module = instance(); const load = vi.fn(async () => module); const host = new ModuleHost(context);
    host.register(registration(load));
    const results = await Promise.all([host.activate('example'), host.activate('example')]);
    expect(load).toHaveBeenCalledTimes(1); expect(results).toEqual([module, module]);
    await host.dispose(); expect(module.dispose).toHaveBeenCalledTimes(1);
  });
  it('rejects undeclared operations before loading a backend', async () => {
    const load = vi.fn(async () => instance()); const host = new ModuleHost(context);
    host.register(registration(load));
    await expect(host.invoke('example', 'another:read', {} as any, [])).rejects.toThrow('Undeclared');
    expect(load).not.toHaveBeenCalled();
  });
  it('routes requests to the owning module', async () => {
    const host = new ModuleHost(context); host.register(registration(async () => instance()));
    expect(await host.invoke('example', 'example:read', {} as any, ['result'])).toBe('result');
    await host.dispose();
  });
  it('allows a failed activation to be retried', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce(instance());
    const host = new ModuleHost(context); host.register(registration(load));
    await expect(host.activate('example')).rejects.toThrow('Unavailable');
    expect(host.list()[0].status).toBe('error');
    await host.activate('example'); expect(load).toHaveBeenCalledTimes(2);
    await host.dispose();
  });
  it('rejects conflicting module identities and channels', () => {
    const host = new ModuleHost(context); const entry = registration(async () => instance());
    host.register(entry);
    expect(() => host.register(entry)).toThrow('Duplicate module');
    expect(() => host.register({ ...entry, manifest: { ...entry.manifest, id: 'other' } })).toThrow('Duplicate module channel');
  });
  it('cleans up a backend that does not implement its declared channels', async () => {
    const dispose = vi.fn(async () => {}); const host = new ModuleHost(context);
    host.register(registration(async () => ({ handlers: {}, dispose })));
    await expect(host.activate('example')).rejects.toThrow('missing handlers');
    expect(dispose).toHaveBeenCalledTimes(1);
  });
  it('waits for activation during shutdown and disposes once', async () => {
    let resolve!: (value: DesktopModule) => void;
    const pending = new Promise<DesktopModule>(r => { resolve = r; });
    const module = instance(); const host = new ModuleHost(context);
    host.register(registration(() => pending));
    const activating = host.activate('example');
    const stopping = host.dispose();
    resolve(module); await activating; await stopping; await host.dispose();
    expect(module.dispose).toHaveBeenCalledTimes(1);
    await expect(host.activate('example')).rejects.toThrow('closing');
  });
});
