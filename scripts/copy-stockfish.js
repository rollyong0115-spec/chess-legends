const fs = require("node:fs");
const path = require("node:path");

const packageRoot = path.dirname(require.resolve("stockfish"));
const bin = path.join(packageRoot, "bin");
const publicDir = path.join(process.cwd(), "public", "stockfish");
const licenseDir = path.join(process.cwd(), "public", "licenses");
const files = [
  "stockfish-19-lite-single.js",
  "stockfish-19-lite-single.wasm",
  "stockfish-19-single.js",
  "stockfish-19-single.wasm"
];

fs.mkdirSync(publicDir, { recursive: true });
fs.mkdirSync(licenseDir, { recursive: true });

for (const file of files) {
  const source = path.join(bin, file);
  if (!fs.existsSync(source)) {
    throw new Error("Stockfish browser asset missing: " + source);
  }
  fs.copyFileSync(source, path.join(publicDir, file));
}

const licenseSource = path.join(packageRoot, "Copying.txt");
if (!fs.existsSync(licenseSource)) {
  throw new Error("Stockfish GPL license file is missing from the installed package.");
}
fs.copyFileSync(licenseSource, path.join(licenseDir, "stockfish-GPL-3.0.txt"));
console.log("Copied Stockfish 19 Lite and Full single-threaded browser engines plus GPL-3.0 license.");
