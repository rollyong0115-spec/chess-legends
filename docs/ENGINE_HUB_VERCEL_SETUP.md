# Chess Legends Engine Hub — Vercel-hosted setup

Chess Legends includes two browser engines from Stockfish.js 19.0.2:

- Lite single-threaded: approximately 1.8 MB, loaded for normal practice.
- Full single-threaded: approximately 94 MiB (99,197,314 bytes for the JS + WASM pair), downloaded only when a player chooses it.

Both engines run on the player's device in a Web Worker. No chess positions are sent to a chess-computation server.

## How it works

1. The `postinstall` script copies the pinned Lite and Full JS/WASM files from the installed `stockfish@19.0.2` package into `public/stockfish/`.
2. Vercel serves those versioned static assets from the same origin as Chess Legends.
3. The Practice page starts with Lite. A player can choose **Download Full Engine** to fetch the Full JS and WASM pair.
4. The files use a one-year immutable browser cache policy. Browser caches can be evicted, so the site detects engine startup failures and falls back to Lite.

No Cloudflare account, R2 bucket, API token, or additional environment variable is required.

## Vercel limits and plan notes

Vercel's current limits documentation lists a 100 MB static-file source upload limit for Hobby CLI deployments. The Full Stockfish WASM file is 99,169,054 bytes, below that threshold, and this project deploys from Git with the assets copied during the build. The deployed build must still be checked after each change.

Vercel Hobby is intended for personal, non-commercial use. Before Chess Legends is operated commercially or monetized, move to a plan and hosting arrangement whose terms permit that use. Hobby usage caps can pause a project when exceeded; it is not a guarantee of uninterrupted free production hosting.

## Verification checklist

- [ ] Vercel deployment completes successfully.
- [ ] `/stockfish/stockfish-19-lite-single.js` and its WASM return HTTP 200.
- [ ] `/stockfish/stockfish-19-single.js` and its WASM return HTTP 200.
- [ ] WASM responses use `application/wasm`.
- [ ] Practice page can download Full and starts the Full engine.
- [ ] An AI move completes with Full selected.
- [ ] Lite fallback works if Full fails to load.

## License

Stockfish.js 19.0.2 is GPL-3.0. The build copies its `Copying.txt` license into `public/licenses/stockfish-GPL-3.0.txt`. Keep the license and corresponding source availability in place when distributing the engine. Review GPL-3.0 obligations before public or commercial launch.

Upstream project: https://github.com/nmrugg/stockfish.js
Pinned package: https://www.npmjs.com/package/stockfish/v/19.0.2
