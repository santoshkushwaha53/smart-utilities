import { Component, computed, signal, Inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Title, Meta } from '@angular/platform-browser';
import { sha3_256, sha3_512 } from 'js-sha3';
import bcrypt from 'bcryptjs';

// ❌ DO NOT import argon2-browser in Angular build (breaks Vercel build)
// import argon2 from 'argon2-browser/dist/argon2.js';
// import * as argon2 from 'argon2-browser';

type Accent = 'blue' | 'purple' | 'pink' | 'green' | 'orange' | 'cyan';

type AlgoId =
  // ✅ Hashing
  | 'sha256' | 'sha512' | 'sha1' | 'md5'
  | 'hmac_sha256'
  | 'pbkdf2_sha256'
  | 'crc32'
  | 'base64_encode' | 'base64_decode'
  | 'hex_encode' | 'hex_decode'
  | 'sha3' | 'bcrypt' | 'argon2'
  // ✅ Encryption
  | 'aes_gcm_encrypt' | 'aes_gcm_decrypt'
  | 'aes_cbc_encrypt' | 'aes_cbc_decrypt'
  | 'rsa_oaep_encrypt' | 'rsa_oaep_decrypt';

type Category = 'Hashing' | 'Encoding' | 'Encryption';

type Algo = {
  id: AlgoId;
  name: string;
  tag: string;             // Recommended / Secure / Legacy etc
  note?: string;           // small extra label
  accent: Accent;
  icon: 'lock'|'key'|'hash'|'shield'|'cube';
  supported: boolean;      // compute works without extra libs
  category: Category;
  learn: {
    what: string;
    usedFor: string[];
    securityNote: string;
    browser: string;
  };
};

const enc = new TextEncoder();
const dec = new TextDecoder();

/** WebCrypto getter (throws a friendly error if missing) */
function ensureCrypto(): Crypto {
  assertBrowser();
  const w = getWin();
  const c = w.crypto as Crypto | undefined;

  if (!c?.subtle) {
    throw new Error('WebCrypto not available. Use https:// or localhost.');
  }
  return c;
}

/** Clipboard helper with fallback (no TS navigator.clipboard typing needed) */
async function copyText(text: string) {
  if (!text) return;

  const nav = globalThis.navigator as any;

  if (nav?.clipboard?.writeText && globalThis.isSecureContext) {
    await nav.clipboard.writeText(text);
    return;
  }

  const doc = (globalThis as any).document;
  if (!doc?.body) {
    throw new Error("Document not available for fallback copy.");
  }

  const ta = doc.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.left = "-9999px";
  ta.style.top = "0";
  ta.style.opacity = "0";

  doc.body.appendChild(ta);
  ta.focus();
  ta.select();
  ta.setSelectionRange(0, ta.value.length);

  const ok = doc.execCommand("copy");
  doc.body.removeChild(ta);

  if (!ok) {
    throw new Error("execCommand copy failed.");
  }
}

let _isBrowser = false;

function setBrowserFlag(v: boolean) {
  _isBrowser = v;
}

function assertBrowser() {
  if (!_isBrowser) {
    throw new Error('This tool runs only in browser (not SSR / Node).');
  }
}

function getWin(): any {
  return (globalThis as any).window ?? globalThis;
}

@Component({
  standalone: true,
  selector: 'app-hash-generator-page',
  imports: [CommonModule, FormsModule],
  templateUrl: './hash-generator.page.html',
  styleUrls: ['./hash-generator.page.scss'],
})
export class HashGeneratorPage {
  // Input/output
  input = signal<string>('');
  output = signal<string>('');
copyState = signal<"" | "copied" | "failed">("");
  // UI
  auto = signal<boolean>(true);
  toast = signal<string>('');
  selected = signal<AlgoId>('sha256');

  // “Learn” modal
  learnOpen = signal<boolean>(false);
  learnAlgo = signal<Algo | null>(null);

  // For HMAC / PBKDF2 / AES / RSA
  secret = signal<string>('');   // salt / secret / password
  // Encryption extras (kept minimal)
  aesPassword = signal<string>('');  // used to derive AES key via PBKDF2
  rsaPublicKeyPem = signal<string>('');   // for RSA-OAEP encrypt
  rsaPrivateKeyPem = signal<string>('');  // for RSA-OAEP decrypt
  ivHex = signal<string>('');             // optional IV override for AES-CBC/AES-GCM (advanced)

  // Optional tuning
  pbkdf2Iterations = signal<number>(100_000);
private algoIdToSlug(id: AlgoId): string {
  return id.replace(/_/g, '-');
}

private slugToAlgoId(slug: string): AlgoId | null {
  const id = slug.replace(/-/g, '_') as AlgoId;
  return this.algos.some(a => a.id === id) ? id : null;
}
  // Hide Document typing issues
  constructor(
  @Inject(DOCUMENT) private doc: any,
  @Inject(PLATFORM_ID) platformId: Object,
  private route: ActivatedRoute,
  private router: Router,
  private title: Title
) {
  setBrowserFlag(isPlatformBrowser(platformId));

  this.route.paramMap.subscribe((params) => {
    const slug = params.get('algo') || 'sha256';
    const algoId = this.slugToAlgoId(slug);

    if (algoId) {
      this.selected.set(algoId);
      this.updateBrowserTitle(algoId);
      if (this.auto() && this.input().trim()) {
        this.generate();
      }
    } else {
      this.router.navigate(['/tools/hash-generator/sha256'], { replaceUrl: true });
    }
  });
}
  charCount = computed(() => this.input().length);

  algos: Algo[] = [
    // -----------------
    // HASHING (WebCrypto / local)
    // -----------------
    {
      id:'sha256', name:'SHA-256', tag:'Recommended', note:'Best default',
      accent:'purple', icon:'shield', supported:true, category:'Hashing',
      learn:{
        what:'A modern cryptographic hash function that outputs 256-bit digest.',
        usedFor:['File integrity checks', 'IDs/caching keys', 'Signatures input (hash first)'],
        securityNote:'One-way. Great for integrity. NOT for password storage (use Argon2/BCrypt/PBKDF2).',
        browser:'Uses WebCrypto: crypto.subtle.digest("SHA-256", …)'
      }
    },
    {
      id:'sha512', name:'SHA-512', tag:'Secure', note:'Stronger digest',
      accent:'purple', icon:'shield', supported:true, category:'Hashing',
      learn:{
        what:'A modern cryptographic hash producing 512-bit digest.',
        usedFor:['Integrity checks', 'Security utilities', 'Hashing large data identifiers'],
        securityNote:'One-way. Excellent for integrity. Not password hashing by itself.',
        browser:'Uses WebCrypto: crypto.subtle.digest("SHA-512", …)'
      }
    },
    {
      id:'hmac_sha256', name:'HMAC-SHA256', tag:'Auth', note:'API signing',
      accent:'green', icon:'key', supported:true, category:'Hashing',
      learn:{
        what:'Hash-based Message Authentication Code using SHA-256 and a shared secret.',
        usedFor:['API request signing', 'Webhook signature verification', 'Message integrity + authenticity'],
        securityNote:'Requires secret key. Secure if secret is strong and kept private.',
        browser:'Uses WebCrypto: importKey + subtle.sign("HMAC", …)'
      }
    },
    {
      id:'pbkdf2_sha256', name:'PBKDF2 (SHA-256)', tag:'Key Derivation', note:'Enterprise common',
      accent:'green', icon:'shield', supported:true, category:'Hashing',
      learn:{
        what:'Password-Based Key Derivation Function (PBKDF2). Slows down brute force by using iterations.',
        usedFor:['Deriving encryption keys from passwords', 'Legacy password hashing (better than plain SHA)'],
        securityNote:'Use high iterations. Modern best is Argon2/BCrypt, but PBKDF2 is still widely used.',
        browser:'Uses WebCrypto: importKey(PBKDF2) + deriveBits'
      }
    },
    {
      id:'sha1', name:'SHA-1', tag:'Legacy', note:'Not recommended',
      accent:'orange', icon:'hash', supported:true, category:'Hashing',
      learn:{
        what:'Older hash algorithm (160-bit). Considered weak for security purposes.',
        usedFor:['Legacy compatibility only', 'Old checksums (non-security)'],
        securityNote:'Do not use for security. Prefer SHA-256/SHA-512.',
        browser:'Uses WebCrypto: crypto.subtle.digest("SHA-1", …)'
      }
    },
    {
      id:'md5', name:'MD5', tag:'Legacy', note:'Fast checksum only',
      accent:'orange', icon:'hash', supported:true, category:'Hashing',
      learn:{
        what:'Very fast legacy hash (128-bit). Broken for security.',
        usedFor:['Non-security checksums', 'Legacy systems compatibility'],
        securityNote:'Never use for passwords or security. Use only for quick non-secure checks.',
        browser:'Computed in pure TypeScript (local)'
      }
    },
    {
      id:'crc32', name:'CRC32', tag:'Checksum', note:'Non-crypto',
      accent:'cyan', icon:'hash', supported:true, category:'Hashing',
      learn:{
        what:'Checksum algorithm (not cryptographic). Detects accidental changes.',
        usedFor:['File transfer error detection', 'Quick checksums', 'Zips/archives'],
        securityNote:'Not secure. Easy to spoof. Use SHA-256 for integrity/security.',
        browser:'Computed in pure TypeScript (local)'
      }
    },

    // -----------------
    // ENCODING
    // -----------------
    {
      id:'base64_encode', name:'Base64 Encode', tag:'Encoding', note:'Reversible',
      accent:'blue', icon:'lock', supported:true, category:'Encoding',
      learn:{
        what:'Encodes bytes to Base64 text (reversible). Not hashing, not encryption.',
        usedFor:['Embedding binary in JSON', 'Transporting data safely in text', 'JWT segments (base64url)'],
        securityNote:'Anyone can decode it. Do not treat as security.',
        browser:'Uses btoa/atob with UTF-8 safe conversion'
      }
    },
    {
      id:'base64_decode', name:'Base64 Decode', tag:'Encoding', note:'Reversible',
      accent:'blue', icon:'lock', supported:true, category:'Encoding',
      learn:{
        what:'Decodes Base64 back to original bytes/text.',
        usedFor:['Decoding tokens or payloads', 'Converting base64 to readable text'],
        securityNote:'Reversible. Not secure.',
        browser:'Uses atob + UTF-8 decode'
      }
    },
    {
      id:'hex_encode', name:'Hex Encode', tag:'Encoding', note:'Reversible',
      accent:'orange', icon:'hash', supported:true, category:'Encoding',
      learn:{
        what:'Encodes bytes to hexadecimal string.',
        usedFor:['Displaying hashes', 'Debugging bytes', 'Interoperability'],
        securityNote:'Reversible. Not security.',
        browser:'Pure TypeScript (UTF-8 -> hex)'
      }
    },
    {
      id:'hex_decode', name:'Hex Decode', tag:'Encoding', note:'Reversible',
      accent:'orange', icon:'hash', supported:true, category:'Encoding',
      learn:{
        what:'Decodes hexadecimal string back to original bytes/text.',
        usedFor:['Parsing hex outputs', 'Interoperability'],
        securityNote:'Reversible. Not security.',
        browser:'Pure TypeScript (hex -> UTF-8)'
      }
    },

    // -----------------
    // ENCRYPTION (WebCrypto)
    // -----------------
    {
      id:'aes_gcm_encrypt', name:'AES-GCM Encrypt', tag:'Recommended', note:'Modern + authenticated',
      accent:'purple', icon:'shield', supported:true, category:'Encryption',
      learn:{
        what:'AES-GCM is modern symmetric encryption with authentication (integrity included).',
        usedFor:['Encrypting notes locally', 'Client-side privacy', 'Encrypting files/text in browser'],
        securityNote:'Use strong password + unique random IV. GCM protects integrity too.',
        browser:'Uses WebCrypto: generateKey/importKey + encrypt({name:"AES-GCM", iv})'
      }
    },
    {
      id:'aes_gcm_decrypt', name:'AES-GCM Decrypt', tag:'Recommended', note:'Modern + authenticated',
      accent:'purple', icon:'shield', supported:true, category:'Encryption',
      learn:{
        what:'Decrypt AES-GCM ciphertext using same key and IV.',
        usedFor:['Decrypt previously encrypted output'],
        securityNote:'If password/IV wrong, decryption fails (good).',
        browser:'Uses WebCrypto: subtle.decrypt({name:"AES-GCM", iv})'
      }
    },
    {
      id:'aes_cbc_encrypt', name:'AES-CBC Encrypt', tag:'Legacy', note:'Prefer GCM',
      accent:'orange', icon:'lock', supported:true, category:'Encryption',
      learn:{
        what:'AES-CBC is older encryption mode (no built-in integrity).',
        usedFor:['Legacy compatibility'],
        securityNote:'CBC does NOT authenticate. Prefer AES-GCM for modern apps.',
        browser:'Uses WebCrypto: encrypt({name:"AES-CBC", iv})'
      }
    },
    {
      id:'aes_cbc_decrypt', name:'AES-CBC Decrypt', tag:'Legacy', note:'Prefer GCM',
      accent:'orange', icon:'lock', supported:true, category:'Encryption',
      learn:{
        what:'Decrypt AES-CBC ciphertext using same key and IV.',
        usedFor:['Legacy compatibility'],
        securityNote:'No integrity. Wrong ciphertext may decrypt to garbage.',
        browser:'Uses WebCrypto: decrypt({name:"AES-CBC", iv})'
      }
    },
    {
      id:'rsa_oaep_encrypt', name:'RSA-OAEP Encrypt', tag:'Advanced', note:'Small secrets only',
      accent:'cyan', icon:'key', supported:true, category:'Encryption',
      learn:{
        what:'Asymmetric encryption: encrypt small data using recipient public key.',
        usedFor:['Encrypting AES keys', 'Encrypting small secrets'],
        securityNote:'Not for large files directly. Use AES for data, RSA to wrap AES key.',
        browser:'Uses WebCrypto: importKey("spki") + encrypt({name:"RSA-OAEP"})'
      }
    },
    {
      id:'rsa_oaep_decrypt', name:'RSA-OAEP Decrypt', tag:'Advanced', note:'Needs private key',
      accent:'cyan', icon:'key', supported:true, category:'Encryption',
      learn:{
        what:'Decrypt RSA-OAEP ciphertext with private key.',
        usedFor:['Decrypt wrapped AES key or small secret'],
        securityNote:'Private key must stay private.',
        browser:'Uses WebCrypto: importKey("pkcs8") + decrypt({name:"RSA-OAEP"})'
      }
    },

    // -----------------
    // OPTIONAL (needs libs)
    // -----------------
    {
      id:'sha3', name:'SHA-3', tag:'Modern', note:'Library required',
      accent:'pink', icon:'cube', supported:true, category:'Hashing',
      learn:{
        what:'SHA-3 is a modern hash family (Keccak). Not in standard WebCrypto.',
        usedFor:['Modern cryptographic hashing', 'Learning'],
        securityNote:'Secure. Needs a small library in browser.',
        browser:'Use npm: js-sha3 (sha3_256/sha3_512)'
      }
    },
    {
      id:'bcrypt', name:'BCrypt', tag:'Password-safe', note:'Library required',
      accent:'green', icon:'shield', supported:true, category:'Hashing',
      learn:{
        what:'Slow password hashing algorithm designed to resist brute force.',
        usedFor:['Password hashing (recommended)'],
        securityNote:'Better than SHA for passwords. In browser it’s heavier.',
        browser:'Use npm: bcryptjs'
      }
    },
    {
      id:'argon2', name:'Argon2', tag:'Password-safe', note:'Library required',
      accent:'green', icon:'shield', supported:true, category:'Hashing',
      learn:{
        what:'Modern password hashing (Argon2id recommended). Strong against GPUs.',
        usedFor:['Best-practice password hashing'],
        securityNote:'Heavy but strongest. Uses WASM library in browser.',
        browser:'Use CDN (argon2-browser UMD) — UI-only, no backend'
      }
    },
  ];

  // Computed selection object
  selectedAlgo = computed(() => this.algos.find(a => a.id === this.selected()) ?? null);

  // Show the “secret” input for these
  needsSecret = computed(() => {
    const id = this.selected();
    return id === 'hmac_sha256' || id === 'pbkdf2_sha256'
        || id.startsWith('aes_') || id.startsWith('rsa_');
  });

  secretLabel = computed(() => {
    const id = this.selected();
    if (id === 'hmac_sha256') return 'HMAC Secret Key';
    if (id === 'pbkdf2_sha256') return 'PBKDF2 Salt / Password';
    if (id.startsWith('aes_')) return 'AES Password (derived key)';
    if (id.startsWith('rsa_')) return 'RSA keys (PEM)';
    return 'Secret';
  });

  onInputChange() {
    if (this.auto()) this.generate();
  }

selectAlgo(id: AlgoId) {
  this.selected.set(id);
  this.updateBrowserTitle(id);

  const slug = this.algoIdToSlug(id);
  this.router.navigate(['/tools/hash-generator', slug]);

  if (id === 'bcrypt' || id === 'argon2' || id.startsWith('rsa_')) {
    this.auto.set(false);
  }

  if (this.auto()) this.generate();
}

  openLearn(a: Algo) {
    this.learnAlgo.set(a);
    this.learnOpen.set(true);
    this.doc.body.style.overflow = 'hidden';
  }

 selectAlgoQuick(id: AlgoId) {
  this.selectAlgo(id);
}

  closeLearn() {
    this.learnOpen.set(false);
    this.learnAlgo.set(null);
    this.doc.body.style.overflow = '';
  }

  clear() {
    this.input.set('');
    this.secret.set('');
    this.aesPassword.set('');
    this.ivHex.set('');
    this.rsaPublicKeyPem.set('');
    this.rsaPrivateKeyPem.set('');
    this.output.set('');
  }

async copy() {
  const text = this.output();
  if (!text?.trim()) {
    this.copyState.set("failed");
    this.showToast("Nothing to copy");
    return;
  }

  try {
    await copyText(text);
    this.copyState.set("copied");
    this.showToast("Copied to clipboard");
  } catch (error) {
    console.error("Copy failed:", error);
    this.copyState.set("failed");
    this.showToast("Copy failed");
  }

  window.clearTimeout((this as any)._copyStateTimer);
  (this as any)._copyStateTimer = window.setTimeout(() => {
    this.copyState.set("");
  }, 1800);
}

private showToast(msg: string) {
  this.toast.set(msg);
  window.clearTimeout((this as any)._toastTimer);
  (this as any)._toastTimer = window.setTimeout(() => {
    this.toast.set("");
  }, 1800);
}

  async generate() {
    try {
      assertBrowser();
    } catch (e: any) {
      this.output.set(e.message);
      return;
    }

    const data = this.input();
    if (!data) {
      this.output.set('');
      return;
    }

    const algo = this.selectedAlgo();
    if (!algo) return;
    const id = this.selected();

    if (id.includes('_decrypt') && id.startsWith('aes_')) {
      if (!((this.aesPassword() || this.secret()).trim())) {
        this.output.set('Enter AES Password first.');
        return;
      }
      if (!this.input().includes('.')) {
        this.output.set('Paste encrypted value in format: base64(iv).base64(ciphertext)');
        return;
      }
    }

    if (!algo.supported) {
      this.output.set('This option needs a small browser library to compute (still UI-only, no backend).');
      return;
    }

    try {
      const result = await this.compute(algo.id, data);
      this.output.set(result);
    } catch (e: any) {
      this.output.set('Error: ' + (e?.message || String(e)));
    }
  }
  private updateBrowserTitle(id: AlgoId) {
  const algo = this.algos.find(a => a.id === id);
  const name = algo?.name || 'Hash Generator';
  this.title.setTitle(`${name} Generator | Smart Utilities`);
}

  // -------------------------
  // Core computations
  // -------------------------
  private async compute(id: AlgoId, text: string): Promise<string> {
    switch (id) {
      // Hashing
      case 'sha1':   return digest('SHA-1', text);
      case 'sha256': return digest('SHA-256', text);
      case 'sha512': return digest('SHA-512', text);
      case 'hmac_sha256': return hmacSha256(this.secret() || 'secret', text);
      case 'pbkdf2_sha256': return pbkdf2Sha256(this.secret() || 'salt', text, this.pbkdf2Iterations());
      case 'md5': return md5(text);
      case 'crc32': return crc32Hex(text);

      // Encoding
      case 'base64_encode': return b64Encode(text);
      case 'base64_decode': return b64Decode(text);
      case 'hex_encode': return toHexUtf8(text);
      case 'hex_decode': return fromHexUtf8(text);

      // Encryption
      case 'aes_gcm_encrypt': return aesEncrypt('AES-GCM', text, this.aesPassword() || this.secret(), this.ivHex());
      case 'aes_gcm_decrypt': return aesDecrypt('AES-GCM', text, this.aesPassword() || this.secret(), this.ivHex());
      case 'aes_cbc_encrypt': return aesEncrypt('AES-CBC', text, this.aesPassword() || this.secret(), this.ivHex());
      case 'aes_cbc_decrypt': return aesDecrypt('AES-CBC', text, this.aesPassword() || this.secret(), this.ivHex());

      case 'rsa_oaep_encrypt':
        return rsaOaepEncrypt(text, this.rsaPublicKeyPem());

      case 'rsa_oaep_decrypt':
        return rsaOaepDecrypt(text, this.rsaPrivateKeyPem());

      case 'sha3':
        return sha3_256(text);

      case 'bcrypt':
        return bcryptHash(text, this.secret() || '10');

      case 'argon2':
        return argon2Hash(text); // ✅ now CDN-based (no bundling)

      default:
        throw new Error('Unsupported');
    }
  }
}

function bcryptHash(text: string, costOrSalt: string) {
  let cost = parseInt(costOrSalt || '10', 10);
  if (Number.isNaN(cost)) cost = 10;
  cost = Math.max(8, Math.min(14, cost));

  const salt = bcrypt.genSaltSync(cost);
  return bcrypt.hashSync(text, salt);
}

/* ============================================================
   ✅ FIXED ARGON2 (CDN runtime; NO npm import; build-safe)
   ============================================================ */

declare global {
  interface Window { argon2?: any; }
}

let argonReady: Promise<any> | null = null;

function loadScriptOnce(src: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`) as HTMLScriptElement | null;
    if (existing) {
      // If already loaded, resolve
      if ((existing as any).dataset?.loaded === '1') return resolve();
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Argon2 script.')), { once: true });
      return;
    }

    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    (s as any).dataset = (s as any).dataset || {};
    s.onload = () => {
      (s as any).dataset.loaded = '1';
      resolve();
    };
    s.onerror = () => reject(new Error('Failed to load Argon2 script.'));
    document.head.appendChild(s);
  });
}

function initArgon2() {
  assertBrowser();

  if (!argonReady) {
    argonReady = (async () => {
      // UMD bundle attaches window.argon2
      await loadScriptOnce('https://cdn.jsdelivr.net/npm/argon2-browser@1.18.0/dist/argon2-bundled.min.js');

      const a = (window as any).argon2;
      if (!a) throw new Error('Argon2 failed to initialize (window.argon2 missing).');

      // If loadWasm exists, call it (optional)
      if (typeof a.loadWasm === 'function') {
        await a.loadWasm({
          // For bundled version, usually not needed, but safe:
          locateFile: (file: string) => file,
        });
      }

      return a;
    })();
  }

  return argonReady;
}

async function argon2Hash(password: string): Promise<string> {
  const argon2 = await initArgon2();

  const salt = new TextEncoder().encode('smartutilities-salt');

  const res = await argon2.hash({
    pass: password,
    salt,
    time: 3,
    mem: 64 * 1024,
    hashLen: 32,
    parallelism: 1,
    type: argon2.ArgonType?.Argon2id ?? 2,
  });

  return res.encoded ?? res.hashHex ?? '';
}

/** -------------------------
 * Hash helpers
 * -------------------------- */

async function digest(alg: 'SHA-1'|'SHA-256'|'SHA-512', text: string) {
  const c = ensureCrypto();
  const buf = await c.subtle.digest(alg, enc.encode(text));
  return bufToHex(buf);
}

function bufToHex(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

async function hmacSha256(secret: string, msg: string) {
  const c = ensureCrypto();
  const key = await c.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await c.subtle.sign('HMAC', key, enc.encode(msg));
  return bufToHex(sig);
}

async function pbkdf2Sha256(salt: string, password: string, iterations: number) {
  const c = ensureCrypto();
  const it = Math.max(10_000, Math.min(500_000, iterations || 100_000));

  const keyMaterial = await c.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await c.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: it },
    keyMaterial,
    256
  );
  return bufToHex(bits);
}

/** -------------------------
 * Encoding helpers
 * -------------------------- */
function b64Encode(text: string) {
  assertBrowser();
  const w = getWin();
  if (!w.btoa) throw new Error('Base64 not supported in this environment.');

  const bytes = enc.encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return w.btoa(bin);
}

function b64Decode(b64: string) {
  let s = (b64 || '').trim();

  // allow base64url (JWT style)
  s = s.replace(/-/g, '+').replace(/_/g, '/');

  // remove whitespace
  s = s.replace(/\s+/g, '');

  // add padding if missing
  while (s.length % 4 !== 0) s += '=';

  // validate before atob (friendlier error)
  if (!/^[A-Za-z0-9+/=]+$/.test(s)) {
    throw new Error('Invalid Base64 string.');
  }

  const bin = globalThis.atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

  return dec.decode(bytes);
}

function toHexUtf8(text: string) {
  const bytes = enc.encode(text);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function fromHexUtf8(hex: string) {
  let clean = (hex || '').trim().replace(/^0x/i, '').replace(/\s+/g, '');

  // allow separators like ":" or "-"
  clean = clean.replace(/[:\-]/g, '');

  if (!clean) return '';

  if (!/^[0-9a-fA-F]+$/.test(clean)) {
    throw new Error('Invalid hex (only 0-9, a-f allowed).');
  }

  if (clean.length % 2 !== 0) {
    throw new Error('Invalid hex length (must be even).');
  }

  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < clean.length; i += 2) {
    bytes[i / 2] = parseInt(clean.slice(i, i + 2), 16);
  }
  return dec.decode(bytes);
}

/** -------------------------
 * AES helpers (UI-only)
 * Output format: base64(iv).base64(ciphertext)
 * -------------------------- */

async function deriveAesKeyFromPassword(
  password: string,
  mode: 'AES-GCM' | 'AES-CBC',
  keyLenBits: 128|256
) {
  const c = ensureCrypto();

  const salt = enc.encode('smartutilities-aes-salt'); // ok for demo
  const keyMaterial = await c.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return c.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 120_000 },
    keyMaterial,
    { name: mode, length: keyLenBits },
    false,
    ['encrypt', 'decrypt']
  );
}

function randBytes(n: number) {
  assertBrowser();
  const w = getWin();
  if (!w.crypto?.getRandomValues) {
    throw new Error('Secure random not available.');
  }
  const a = new Uint8Array(n);
  w.crypto.getRandomValues(a);
  return a;
}

function bytesToB64(bytes: Uint8Array) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return globalThis.btoa(bin);
}

function b64ToBytes(b64: string) {
  const bin = globalThis.atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function parseIvHexOrRandom(ivHex: string, bytesLen: number) {
  const clean = (ivHex || '').trim().replace(/^0x/i, '').replace(/\s+/g, '');
  if (!clean) return randBytes(bytesLen);
  if (clean.length !== bytesLen * 2) throw new Error(`IV must be ${bytesLen} bytes (${bytesLen * 2} hex chars).`);
  const iv = new Uint8Array(bytesLen);
  for (let i = 0; i < clean.length; i += 2) iv[i / 2] = parseInt(clean.slice(i, i + 2), 16);
  return iv;
}

async function aesEncrypt(
  mode: 'AES-GCM' | 'AES-CBC',
  plaintext: string,
  password: string,
  ivHex: string
) {
  if (!password) throw new Error('Enter AES Password (used to derive key).');

  const c = ensureCrypto();
  const iv =
    mode === 'AES-GCM'
      ? parseIvHexOrRandom(ivHex, 12)
      : parseIvHexOrRandom(ivHex, 16);

  const key = await deriveAesKeyFromPassword(password, mode, 256);

  const alg = mode === 'AES-GCM'
    ? { name: 'AES-GCM', iv }
    : { name: 'AES-CBC', iv };

  const ct = await c.subtle.encrypt(alg as any, key, enc.encode(plaintext));
  return `${bytesToB64(iv)}.${bytesToB64(new Uint8Array(ct))}`;
}

async function aesDecrypt(
  mode: 'AES-GCM' | 'AES-CBC',
  payload: string,
  password: string,
  _ivHex: string
) {
  if (!password) throw new Error('Enter AES Password (used to derive key).');

  const parts = payload.trim().split('.');
  if (parts.length !== 2) throw new Error('Invalid format. Expected base64(iv).base64(ciphertext).');

  const iv = b64ToBytes(parts[0]);
  const ct = b64ToBytes(parts[1]);

  const c = ensureCrypto();
  const key = await deriveAesKeyFromPassword(password, mode, 256);

  const alg = mode === 'AES-GCM'
    ? { name: 'AES-GCM', iv }
    : { name: 'AES-CBC', iv };

  const pt = await c.subtle.decrypt(alg as any, key, ct);
  return dec.decode(new Uint8Array(pt));
}

/** -------------------------
 * RSA-OAEP helpers (PEM import)
 * Input for encrypt: plaintext
 * Output: base64(ciphertext)
 * -------------------------- */

function pemToArrayBuffer(pem: string) {
  const clean = pem
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s+/g, '');
  const bytes = b64ToBytes(clean);
  return bytes.buffer;
}

async function importRsaPublicKey(pem: string) {
  if (!pem?.includes('BEGIN PUBLIC KEY')) throw new Error('Paste a valid RSA PUBLIC KEY PEM (-----BEGIN PUBLIC KEY-----).');
  const c = ensureCrypto();
  return c.subtle.importKey(
    'spki',
    pemToArrayBuffer(pem),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt']
  );
}

async function importRsaPrivateKey(pem: string) {
  if (!pem?.includes('BEGIN PRIVATE KEY')) throw new Error('Paste a valid RSA PRIVATE KEY PEM (-----BEGIN PRIVATE KEY-----).');
  const c = ensureCrypto();
  return c.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(pem),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['decrypt']
  );
}

async function rsaOaepEncrypt(text: string, publicPem: string) {
  const c = ensureCrypto();
  const key = await importRsaPublicKey(publicPem);
  const ct = await c.subtle.encrypt({ name: 'RSA-OAEP' }, key, enc.encode(text));
  return bytesToB64(new Uint8Array(ct));
}

async function rsaOaepDecrypt(b64Cipher: string, privatePem: string) {
  const c = ensureCrypto();
  const key = await importRsaPrivateKey(privatePem);
  const ct = b64ToBytes(b64Cipher.trim());
  const pt = await c.subtle.decrypt({ name: 'RSA-OAEP' }, key, ct);
  return dec.decode(new Uint8Array(pt));
}

/** -------------------------
 * CRC32
 * -------------------------- */
function crc32Hex(str: string) {
  let crc = 0 ^ -1;
  for (let i = 0; i < str.length; i++) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ str.charCodeAt(i)) & 0xff];
  }
  crc = (crc ^ -1) >>> 0;
  return crc.toString(16).padStart(8, '0');
}
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();

/** -------------------------
 * MD5 (pure TS) — learning only
 * -------------------------- */
function md5(input: string): string {
  function rrot(x: number, c: number) { return (x << c) | (x >>> (32 - c)); }
  function toWords(str: string) {
    const bytes = enc.encode(str);
    const n = (((bytes.length + 8) >>> 6) + 1) * 16;
    const w = new Uint32Array(n);
    for (let i = 0; i < bytes.length; i++) w[i >> 2] |= bytes[i] << ((i % 4) * 8);
    w[bytes.length >> 2] |= 0x80 << ((bytes.length % 4) * 8);
    const bitLen = bytes.length * 8;
    w[n - 2] = bitLen >>> 0;
    w[n - 1] = (bitLen / 0x100000000) >>> 0;
    return w;
  }

  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0;

  const S = [
    7,12,17,22, 7,12,17,22, 7,12,17,22, 7,12,17,22,
    5,9,14,20, 5,9,14,20, 5,9,14,20, 5,9,14,20,
    4,11,16,23, 4,11,16,23, 4,11,16,23, 4,11,16,23,
    6,10,15,21, 6,10,15,21, 6,10,15,21, 6,10,15,21
  ];

  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const w = toWords(input);

  for (let i = 0; i < w.length; i += 16) {
    let a = a0, b = b0, c = c0, d = d0;

    for (let j = 0; j < 64; j++) {
      let f = 0, g = 0;
      if (j < 16) { f = (b & c) | ((~b) & d); g = j; }
      else if (j < 32) { f = (d & b) | ((~d) & c); g = (5 * j + 1) % 16; }
      else if (j < 48) { f = b ^ c ^ d; g = (3 * j + 5) % 16; }
      else { f = c ^ (b | (~d)); g = (7 * j) % 16; }

      const tmp = d;
      d = c;
      c = b;
      const sum = (a + f + K[j] + w[i + g]) >>> 0;
      b = (b + rrot(sum, S[j])) >>> 0;
      a = tmp;
    }

    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }

  return [a0, b0, c0, d0].map(x => {
    const b1 = x & 0xff, b2 = (x >>> 8) & 0xff, b3 = (x >>> 16) & 0xff, b4 = (x >>> 24) & 0xff;
    return [b1, b2, b3, b4].map(n => n.toString(16).padStart(2, '0')).join('');
  }).join('');
  
}
