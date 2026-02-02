declare module 'argon2-browser' {
  export interface Argon2HashOptions {
    pass: string | Uint8Array;
    salt?: string | Uint8Array;
    time?: number;
    mem?: number;
    hashLen?: number;
    parallelism?: number;
    type?: number;
  }

  export interface Argon2HashResult {
    hash: Uint8Array;
    hashHex: string;
    encoded: string;
  }

  export function hash(
    options: Argon2HashOptions
  ): Promise<Argon2HashResult>;
}
declare module 'argon2-browser/dist/argon2.js' {
  const argon2: any;
  export default argon2;
}
