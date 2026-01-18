// ─────────────────────────────────────────────────────────────
// src/app/services/asset-cache.service.ts
//
// Dynamic Asset Cache System
// • Downloads ALL images from API ONLY when the manifest hash changes
// • Never re-downloads if hash is same → SUPER FAST startup
// • Works on iOS, Android, Browser (browser uses remote URL only)
// • Automatically creates folder structure while saving
// ─────────────────────────────────────────────────────────────

import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Preferences } from '@capacitor/preferences';
import { environment } from '../../environments/environment';

// ─────────────────────────────────────────────────────────────
// Manifest model from server
// ─────────────────────────────────────────────────────────────
interface ImageManifest {
  hash: string;        // 🔥 Unique hash to detect asset updates
  files: string[];     // all relative file paths inside assets
}

// 🔑 Key used to store last cached manifest hash locally
const MANIFEST_HASH_KEY = 'sohum_manifest_hash';

@Injectable({ providedIn: 'root' })
export class AssetCacheService {

  // Base API URLs
  // 👇 This may be 'http://localhost:4000/api' in your env
  private apiBase = environment.apiBase;

  // ⭐ Strip trailing "/api" only for static + manifest
  private apiRoot = this.apiBase.replace(/\/api\/?$/, '');

  // Now these match your Express routes:
  //   app.use('/static', express.static(...))
  //   app.get('/assets/images/manifest', ...)
  private staticBase = `${this.apiRoot}/static/assets`;
  private manifestUrl = `${this.apiRoot}/assets/images/manifest`;

  // ─────────────────────────────────────────────────────────────
  // INIT — called from AppComponent
  // • Fetch manifest
  // • If hash changed → download all images
  // • If same hash → skip everything (0 network calls)
  // ─────────────────────────────────────────────────────────────
  async init(): Promise<void> {
    console.log('[AssetCache] init() started');

    // 1) Fetch manifest from API
    const manifest = await this.fetchManifest();
    if (!manifest) {
      console.warn('[AssetCache] No manifest, skip caching.');
      return;
    }

    // 2) Read stored hash
    const { value: storedHash } = await Preferences.get({ key: MANIFEST_HASH_KEY });
    console.log('[AssetCache] storedHash =', storedHash ?? '(none)');
    console.log('[AssetCache] remoteHash =', manifest.hash);

    // 3) If same → skip EVERYTHING
    if (storedHash === manifest.hash) {
      console.log('[AssetCache] Hash matched → assets already cached. No downloads.');
      return;
    }

    // 4) Hash changed → download fresh files
    console.log('[AssetCache] Hash changed → downloading all assets…');

    await this.cacheAllAssets(manifest.files);

    // 5) Save new hash
    await Preferences.set({
      key: MANIFEST_HASH_KEY,
      value: manifest.hash,
    });

    console.log('[AssetCache] caching completed. Updated hash saved:', manifest.hash);
  }

  // ─────────────────────────────────────────────────────────────
  // Resolve image path for IMG tags
  // • Web:
  //     -> always use remote /static/assets/... URL
  // • Native (iOS/Android):
  //     -> try local FILE URL from Capacitor
  //     -> if missing, fallback to remote /static/assets/... URL
  // ─────────────────────────────────────────────────────────────
  async resolveUrl(relativePath: string): Promise<string> {
    const localPath = `cached-assets/${relativePath}`;

    // 🔹 On WEB: do NOT use Capacitor DATA URLs; just point to backend static URL
    if (Capacitor.getPlatform() === 'web') {
      return `${this.staticBase}/${relativePath}`;
    }

    // 🔹 On native platforms, try the cached file first
    try {
      const result = await Filesystem.getUri({
        directory: Directory.Data,
        path: localPath,
      });

      // e.g. capacitor://localhost/_capacitor_file_/... -> safe for <img src>
      return Capacitor.convertFileSrc(result.uri);
    } catch {
      // File not found → use remote
      return `${this.staticBase}/${relativePath}`;
    }
  }

  // ─────────────────────────────────────────────────────────────
  // Fetch Manifest JSON (hash + file list)
  // ─────────────────────────────────────────────────────────────
  private async fetchManifest(): Promise<ImageManifest | null> {
    try {
      const res = await fetch(this.manifestUrl);
      if (!res.ok) {
        console.warn('[AssetCache] Manifest request failed:', res.status);
        return null;
      }

      const data = await res.json();
      return data as ImageManifest;
    } catch (err) {
      console.error('[AssetCache] Manifest fetch error:', err);
      return null;
    }
  }

  // ─────────────────────────────────────────────────────────────
  // Cache ALL image files (parallel)
  // ─────────────────────────────────────────────────────────────
  private async cacheAllAssets(files: string[]): Promise<void> {
    console.log('[AssetCache] Downloading', files.length, 'assets…');

    await Promise.all(files.map(path => this.downloadAndSave(path)));

    console.log('[AssetCache] All assets downloaded & saved.');
  }

  // ─────────────────────────────────────────────────────────────
  // Download + Save in local filesystem
  // Auto-creates nested folders (e.g. images/planets/sun.png)
  // ─────────────────────────────────────────────────────────────
  private async downloadAndSave(relativePath: string): Promise<void> {
    const url = `${this.staticBase}/${relativePath}`;
    const localFile = `cached-assets/${relativePath}`;

    try {
      // 1) Download binary file
      const resp = await fetch(url);
      if (!resp.ok) {
        console.warn('[AssetCache] Failed to download:', url);
        return;
      }

      const arrayBuffer = await resp.arrayBuffer();
      const base64 = this.toBase64(arrayBuffer);

      // 2) Ensure folder exists
      const folder = localFile.substring(0, localFile.lastIndexOf('/'));

      await Filesystem.mkdir({
        directory: Directory.Data,
        path: folder,
        recursive: true,
      }).catch(() => { /* already exists */ });

      // 3) Write the file
      await Filesystem.writeFile({
        directory: Directory.Data,
        path: localFile,
        data: base64,
      });

      // console.log('[AssetCache] Saved:', relativePath);
    } catch (error) {
      console.warn('[AssetCache] Save failed for', relativePath, error);
    }
  }

  // ─────────────────────────────────────────────────────────────
  // Convert binary → Base64 for Capacitor
  // ─────────────────────────────────────────────────────────────
  private toBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';

    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }

    return btoa(binary);
  }
}
