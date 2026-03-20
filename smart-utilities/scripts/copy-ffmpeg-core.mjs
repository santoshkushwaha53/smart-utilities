import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function copy(from, to) {
  if (!fs.existsSync(from)) throw new Error(`Missing: ${from}`);
  fs.copyFileSync(from, to);
  console.log(`✓ ${path.relative(process.cwd(), to)}`);
}

function main() {
  const pkg = "@ffmpeg/core"; // single-thread (recommended)

  const pkgRoot = path.dirname(require.resolve(`${pkg}/package.json`));
  const dist = path.join(pkgRoot, "dist");

  const outDir = path.join(process.cwd(), "src", "assets", "ffmpeg");
  ensureDir(outDir);

  copy(path.join(dist, "ffmpeg-core.js"), path.join(outDir, "ffmpeg-core.js"));
  copy(path.join(dist, "ffmpeg-core.wasm"), path.join(outDir, "ffmpeg-core.wasm"));

  // remove MT worker if it exists (prevents MT error)
  const worker = path.join(outDir, "ffmpeg-core.worker.js");
  if (fs.existsSync(worker)) {
    fs.unlinkSync(worker);
    console.log("✓ removed src/assets/ffmpeg/ffmpeg-core.worker.js (single-thread)");
  }

  console.log("Done. Restart ng serve.");
}

main();
