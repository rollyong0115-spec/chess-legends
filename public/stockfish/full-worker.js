/* Same-origin bootstrap: the large engine and WASM stay on the R2 asset host. */
const params = new URL(self.location.href).searchParams;
const base = (params.get("base") || "").replace(/\/+$/, "");
if (!base || !/^https:\/\//i.test(base)) {
  throw new Error("Chess Legends Full Engine asset host is not configured.");
}
self.Module = {
  locateFile(path) {
    return base + "/" + path;
  }
};
importScripts(base + "/stockfish-19-single.js");
