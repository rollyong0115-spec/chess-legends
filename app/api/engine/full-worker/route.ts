export const dynamic = "force-dynamic";

export async function GET() {
  const configuredBase = process.env.NEXT_PUBLIC_STOCKFISH_FULL_BASE_URL || "";
  let base = "";

  try {
    const parsed = new URL(configuredBase);
    if (parsed.protocol === "https:" && !parsed.username && !parsed.password && !parsed.search && !parsed.hash) {
      base = parsed.toString().replace(/\/+$/, "");
    }
  } catch {
    // Leave the base empty so the route returns a safe configuration error.
  }

  if (!base) {
    return new Response("Full Stockfish engine is not configured.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const script = [
    "self.Module = { locateFile: function (path) { return " + JSON.stringify(base + "/") + " + path; } };",
    "importScripts(" + JSON.stringify(base + "/stockfish-19-single.js") + ");",
  ].join("\n");

  return new Response(script, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
