import fs from "node:fs";
import path from "node:path";

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function copy(from, to) {
  if (!fs.existsSync(from)) throw new Error(`Missing: ${from}`);
  fs.copyFileSync(from, to);
  console.log(`✓ ${path.relative(process.cwd(), to)}`);
}

function pickCoreFiles() {
  const pkgRoot = path.join(process.cwd(), "node_modules", "@ffmpeg", "core");

  const candidates = [
    {
      js: path.join(pkgRoot, "dist", "umd", "ffmpeg-core.js"),
      wasm: path.join(pkgRoot, "dist", "umd", "ffmpeg-core.wasm"),
    },
    {
      js: path.join(pkgRoot, "dist", "esm", "ffmpeg-core.js"),
      wasm: path.join(pkgRoot, "dist", "esm", "ffmpeg-core.wasm"),
    },
    {
      js: path.join(pkgRoot, "dist", "ffmpeg-core.js"),
      wasm: path.join(pkgRoot, "dist", "ffmpeg-core.wasm"),
    },
  ];

  for (const c of candidates) {
    if (fs.existsSync(c.js) && fs.existsSync(c.wasm)) return c;
  }

  throw new Error(
    `Cannot find ffmpeg-core.js/wasm under ${pkgRoot}. Did you run: npm i @ffmpeg/core ?`
  );
}

function rmDir(p) {
  if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
}

function main() {
  const { js, wasm } = pickCoreFiles();

  // Always ensure Angular assets exist
  const srcAssets = path.join(process.cwd(), "src", "assets");
  ensureDir(srcAssets);

  const targets = [
    path.join(srcAssets, "ffmpeg"),
  ];

  // Optional Vite-style public/ (only if it exists)
  const publicDir = path.join(process.cwd(), "public");
  if (fs.existsSync(publicDir)) targets.push(path.join(publicDir, "assets", "ffmpeg"));

  for (const t of targets) rmDir(t);
  for (const t of targets) {
    ensureDir(t);
    copy(js, path.join(t, "ffmpeg-core.js"));
    copy(wasm, path.join(t, "ffmpeg-core.wasm"));

    // Make sure MT worker is not present (prevents your worker-missing error)
    const worker = path.join(t, "ffmpeg-core.worker.js");
    if (fs.existsSync(worker)) fs.unlinkSync(worker);
  }

  console.log("Done. Restart ng serve.");
}

main();
