import { getContext, setContext } from 'svelte';

const KEY = Symbol('mustrain.cleanup');

/** Opens the cleanup helper (T29). The shell sets it; any screen below can use it. */
export type OpenCleanup = () => void;

export function provideCleanup(open: OpenCleanup): void {
  setContext(KEY, open);
}

/** The opener, or undefined when there is no storage (nothing to clean up). */
export function useCleanup(): OpenCleanup | undefined {
  return getContext<OpenCleanup | undefined>(KEY);
}
