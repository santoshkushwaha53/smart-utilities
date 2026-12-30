/** Audio the person has made, kept in this browser until they delete it. Nothing is sent anywhere. */
export type Saved = { id: number; text: string; details: string; blob: Blob; name: string };

const DB = "voice-history";
const STORE = "audio";

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => (db.close(), resolve(request.result));
      tx.onabort = () => (db.close(), reject(tx.error));
    };
  });
}

/** newest first */
export const listSaved = () => run<Saved[]>("readonly", (s) => s.getAll()).then((all) => all.reverse());
export const keepSaved = (item: Saved) => run("readwrite", (s) => s.put(item));
export const deleteSaved = (id: number) => run("readwrite", (s) => s.delete(id));
export const deleteAllSaved = () => run("readwrite", (s) => s.clear());

/** ask the browser not to clear our files when space runs low; it may say no */
export const askToKeep = () => void navigator.storage?.persist?.().catch(() => {});
