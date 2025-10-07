// src/app/services/storage-init.service.ts
import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Storage } from '@ionic/storage-angular';
import { Drivers } from '@ionic/storage';
import localForage from 'localforage';
import { defineMemoryDriver, MEMORY_DRIVER_NAME } from './memory-driver';

@Injectable({ providedIn: 'root' })
export class StorageInitService {
  private _ready?: Promise<void>;
  private _driverName: string | null = null;

  constructor(
    private storage: Storage,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  get driverName() { return this._driverName; }

  init(): Promise<void> {
    if (this._ready) return this._ready;

    this._ready = (async () => {
      if (!isPlatformBrowser(this.platformId)) {
        this._driverName = 'ssr-none';
        return;
      }

      // Try normal drivers first (IndexedDB -> LocalStorage)
      try {
        try { await (this.storage as any).defineDriver?.(Drivers.IndexedDB); } catch {}
        try { await (this.storage as any).defineDriver?.(Drivers.LocalStorage); } catch {}
        try { await localForage.setDriver([localForage.INDEXEDDB, localForage.LOCALSTORAGE]); } catch {}

        await this.storage.create();

        // Which driver did Ionic Storage's internal localForage pick?
        const lfInst = (this.storage as any)._db as (typeof localForage) | undefined;
        let driver: string | null = null;

        if (lfInst) {
          try {
            await lfInst.ready();
            driver = lfInst.driver();
          } catch {}
        }
        if (!driver) {
          try {
            await localForage.ready();
            driver = localForage.driver();
          } catch {}
        }

        if (driver) {
          this._driverName = driver;
          return; // success with persistent driver
        }

        throw new Error('No persistent driver available');
      } catch {
        // fall through to memory driver
      }

      // ---- MEMORY FALLBACK ----
      await defineMemoryDriver();
      await localForage.setDriver(MEMORY_DRIVER_NAME);

      // Recreate Ionic Storage so it inherits the current driver
      await this.storage.create();

      // Ensure the internal instance also uses memory
      const lfInst2 = (this.storage as any)._db as (typeof localForage) | undefined;
      if (lfInst2) {
        try { await lfInst2.setDriver(MEMORY_DRIVER_NAME); } catch {}
        await lfInst2.ready();
        this._driverName = lfInst2.driver();
        return;
      }

      await localForage.ready();
      this._driverName = localForage.driver();
    })();

    return this._ready;
  }
}
