/// <reference lib="webworker" />
import { hashChunked } from './contentId';
import type { HashRequest, HashResponse } from './hasher';

/** Background worker computing content ids (SPEC §13 D13), so hashing never blocks the UI. */
const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = async (e: MessageEvent<HashRequest>) => {
  const { n, blob, chunkBytes } = e.data;
  let reply: HashResponse;
  try {
    reply = { n, id: await hashChunked(blob, chunkBytes) };
  } catch (err) {
    reply = { n, error: err instanceof Error ? err.message : String(err) };
  }
  scope.postMessage(reply);
};
