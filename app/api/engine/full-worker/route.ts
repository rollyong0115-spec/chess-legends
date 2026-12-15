export const dynamic = "force-dynamic";

export async function GET() {
  const configuredBase = process.env.NEXT_PUBLIC_STOCKFISH_FULL_BASE_URL || "";
  const base = configuredBase.replace(/\\/+$/, "");

  if (!/^https:\\/\\/[a-z0-9.-]+(?::[0-9]+)?(?:\\/[^\\s]*)?$/i.test(base)) {
    return new Response("Full Stockfish engine is not configured.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const script = [
    "self.Module = { locateFile: function (path) { return " + JSON.stringify(base + "/") + " + path; } };",
    "importScripts(" + JSON.stringify(base + "/stockfish-19-single.js") + ");",
  ].join("\\n");

  return new Response(script, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
