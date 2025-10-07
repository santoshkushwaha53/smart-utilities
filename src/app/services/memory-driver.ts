import localForage from 'localforage';

export const MEMORY_DRIVER_NAME = 'memoryDriver';

export async function defineMemoryDriver(): Promise<void> {
  // Avoid redefining
  const anyLF = localForage as any;
  if (anyLF._definedDrivers?.includes(MEMORY_DRIVER_NAME)) return;

  const store = new Map<string, any>();
  const memoryDriver = {
    _driver: MEMORY_DRIVER_NAME,
    _support: true,
    _initStorage: () => Promise.resolve(),
    clear: () => { store.clear(); return Promise.resolve(); },
    getItem: (k: string) => Promise.resolve(store.has(k) ? store.get(k) : null),
    key: (n: number) => Promise.resolve(Array.from(store.keys())[n] ?? null),
    keys: () => Promise.resolve(Array.from(store.keys())),
    length: () => Promise.resolve(store.size),
    removeItem: (k: string) => { store.delete(k); return Promise.resolve(); },
    setItem: (k: string, v: any) => { store.set(k, v); return Promise.resolve(v); },
    iterate<T, U = any>(cb: (v: T, k: string, i: number) => U | void | Promise<U | void>) {
      const entries = Array.from(store.entries());
      let i = 0;
      return (async () => {
        for (const [k, v] of entries) {
          const r = await cb(v as T, k, i++);
          if (r !== undefined) return r as U;
        }
        return undefined;
      })();
    },
  };

  await localForage.defineDriver(memoryDriver as any);
}
