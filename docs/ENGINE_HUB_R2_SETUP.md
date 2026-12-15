# Chess Legends Engine Hub — Cloudflare R2 setup

This repository contains a manual GitHub Actions workflow that publishes the pinned Stockfish.js 19.0.2 full single-threaded browser engine to a Cloudflare R2 bucket. The browser downloads the engine only after a player chooses it; chess calculations then run on the player's device.

## Why the single-threaded full build

The full multi-threaded build needs cross-origin isolation headers (Cross-Origin-Opener-Policy and Cross-Origin-Embedder-Policy). The full single-threaded build is approximately 99.2 MB and avoids those headers. Its matching JavaScript worker and WASM file must remain together at the same asset path.

## One-time Cloudflare setup

1. Create an R2 bucket, for example chess-legends-engines.
2. Enable public access using an R2 custom domain, for example https://engine.your-domain.example. Do not use the private S3 API endpoint as the public browser URL.
3. Create an R2 API token scoped only to this bucket with Object Read & Write permissions. Keep the access key and secret private.
4. In the R2 bucket settings, add a CORS policy allowing GET and HEAD from the production site origin. Example policy (replace the origin with the exact live site origin):
   
   [
     {
       "AllowedOrigins": ["https://chess-legends-eta.vercel.app"],
       "AllowedMethods": ["GET", "HEAD"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["Content-Length", "Content-Type", "ETag"],
       "MaxAgeSeconds": 86400
     }
   ]

5. In GitHub → Settings → Secrets and variables → Actions, add these repository secrets:
   - R2_ACCOUNT_ID
   - R2_ACCESS_KEY_ID
   - R2_SECRET_ACCESS_KEY
   - R2_BUCKET_NAME
   - R2_PUBLIC_BASE_URL — the public custom-domain base, e.g. https://engine.your-domain.example
6. Run GitHub Actions → Publish Stockfish Full Engine to Cloudflare R2 → Run workflow.
6. Confirm the following public objects load:
   - /stockfish/19.0.2/stockfish-19-single.js
   - /stockfish/19.0.2/stockfish-19-single.wasm
   - /stockfish/19.0.2/Copying.txt
   - /stockfish/19.0.2/stockfish.js-v19.0.2-source.tar.gz

The workflow uploads the engine with immutable one-year cache headers. Configure CORS in the R2 dashboard as shown above; the R2 custom domain must be active before the site can use the assets.

## Vercel configuration

After the R2 custom domain is live, add this Production environment variable in Vercel:

    NEXT_PUBLIC_STOCKFISH_FULL_BASE_URL=https://engine.your-domain.example/stockfish/19.0.2

Use the actual public URL you configured. Redeploy the site after setting it. The browser worker bootstrap is same-origin; it imports the full engine from the configured asset host and loads the matching WASM from that same host.

## Verification checklist

- [ ] GitHub Actions workflow completed successfully.
- [ ] R2 custom-domain URLs return HTTP 200.
- [ ] JavaScript is served as text/javascript.
- [ ] WASM is served as application/wasm.
- [ ] R2 CORS permits the production site origin.
- [ ] Vercel Production has NEXT_PUBLIC_STOCKFISH_FULL_BASE_URL.
- [ ] On the Practice page, select Download Full Engine and wait for the download to finish.
- [ ] Confirm the engine status changes to Full Stockfish 19 and that an AI move completes.

## Cost and privacy notes

R2 stores and serves static files; it does not calculate moves. The player's browser performs the search locally. Cloudflare R2's standard storage and operation allowances/pricing may change; check the current Cloudflare pricing page before launch. Browser caching is controlled by the immutable asset URLs and cache headers, but browsers may evict cached data.

## GPL-3.0 source availability

Stockfish.js is GPL-3.0. This workflow publishes the matching upstream source archive and license text next to the browser build. Keep these objects publicly accessible for as long as the corresponding engine build is distributed. Review GPL-3.0 obligations for every distribution channel before launch; this technical note is not legal advice.

Upstream: https://github.com/nmrugg/stockfish.js
Pinned release: https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2
