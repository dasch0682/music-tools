import { afterEach, describe, expect, it, vi } from 'vitest';
import { SW_SCOPE, SW_URL } from '../deploy';
import { registerServiceWorker, type UpdateControls } from './register';

type Handler = () => void;

function fakeRegistration(waiting?: unknown) {
  const handlers: Record<string, Handler> = {};
  return {
    waiting,
    installing: undefined as unknown,
    addEventListener: (t: string, fn: Handler) => (handlers[t] = fn),
    update: vi.fn(async () => {}),
    handlers,
  };
}

function setup(controller: unknown, registration: ReturnType<typeof fakeRegistration>) {
  const sw = {
    controller,
    register: vi.fn(async () => registration),
    addEventListener: vi.fn(),
  };
  Object.defineProperty(navigator, 'serviceWorker', { value: sw, configurable: true });
  return sw;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('registerServiceWorker', () => {
  it('registers the script with the shared scope', async () => {
    const sw = setup({}, fakeRegistration());
    registerServiceWorker({ onUpdateReady: () => {} });
    await flush();
    expect(sw.register).toHaveBeenCalledWith(SW_URL, { scope: SW_SCOPE });
  });

  it('offers an update when a new worker finishes installing and the page is controlled', async () => {
    const reg = fakeRegistration();
    setup({}, reg);
    const onUpdateReady = vi.fn();
    registerServiceWorker({ onUpdateReady });
    await flush();
    const worker = { state: 'installing', postMessage: vi.fn(), addEventListener: vi.fn() };
    reg.installing = worker;
    reg.handlers.updatefound?.();
    const onState = worker.addEventListener.mock.calls[0]?.[1] as Handler;
    worker.state = 'installed';
    onState();
    expect(onUpdateReady).toHaveBeenCalledTimes(1);
    (onUpdateReady.mock.calls[0]?.[0] as UpdateControls).applyUpdate();
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  });

  it('offers nothing on the first install (page not yet controlled)', async () => {
    const reg = fakeRegistration();
    setup(null, reg);
    const onUpdateReady = vi.fn();
    registerServiceWorker({ onUpdateReady });
    await flush();
    const worker = { state: 'installing', postMessage: vi.fn(), addEventListener: vi.fn() };
    reg.installing = worker;
    reg.handlers.updatefound?.();
    worker.state = 'installed';
    (worker.addEventListener.mock.calls[0]?.[1] as Handler)();
    expect(onUpdateReady).not.toHaveBeenCalled();
  });

  it('offers an already waiting worker found at registration', async () => {
    const waiting = { postMessage: vi.fn() };
    setup({}, fakeRegistration(waiting));
    const onUpdateReady = vi.fn();
    registerServiceWorker({ onUpdateReady });
    await flush();
    expect(onUpdateReady).toHaveBeenCalledTimes(1);
  });

  it('does nothing without service-worker support', () => {
    const onUpdateReady = vi.fn();
    expect(() => registerServiceWorker({ onUpdateReady })).not.toThrow();
    expect(onUpdateReady).not.toHaveBeenCalled();
  });
});
