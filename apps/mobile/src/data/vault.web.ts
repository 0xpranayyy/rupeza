import { MemoryStore } from '@rupeza/core';

/** Browsers have no secure enclave to lean on, so the web preview forgets on reload. */
export const vault = new MemoryStore();
