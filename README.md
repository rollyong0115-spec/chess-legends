# Chess Legends

Chess Legends is a web-based chess community project built with Next.js, React, TypeScript, Supabase, and Stockfish. Its product direction includes online chess, player profiles, practice against an engine, clans, rankings, and game analysis.

## Technology

- Next.js 15 and React 19
- TypeScript
- Supabase SSR and Supabase JS for authentication and backend integration
- `chess.js` for chess rules and move handling
- `react-chessboard` for the chessboard UI
- Stockfish 19 package for engine-powered analysis
- ESLint for static code checks

## Local development

1. Install Node.js (use a current LTS release).
2. Clone this repository and install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env.local`.
4. Set the Supabase project URL and public publishable key:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - If your project still uses the legacy anon key, the optional `NEXT_PUBLIC_SUPABASE_ANON_KEY` variable is documented in the example.
5. Start the development server:
   ```bash
   npm run dev
   ```
6. Open http://localhost:3000.

Useful checks:
```bash
npm run lint
npm run build
```

The postinstall script copies the Stockfish assets as part of dependency installation.

## Deployment

The project is configured as a Next.js application and has previously been deployed on Vercel. Import the GitHub repository into Vercel, configure the same public Supabase environment variables in the project settings, and deploy the selected branch.

For a separate engine-hosting setup, see [Engine Hub Vercel Setup](docs/ENGINE_HUB_VERCEL_SETUP.md).

## Backend and security

- Use a Supabase project configured for this application.
- Keep Row Level Security enabled on exposed tables and review every policy before production.
- Never put a Supabase service-role key, database password, or other privileged secret in a `NEXT_PUBLIC_*` variable or browser code.
- Treat all client-submitted profile, rating, game, clan, and chat data as untrusted until validated and authorized server-side.
- Review account recovery, email redirects, rate limits, moderation, abuse reporting, and data deletion before opening the service broadly.

## Project documentation

- [Phase 3 online multiplayer plan](docs/PHASE_3_ONLINE_MULTIPLAYER_PLAN.md)
- [Engine Hub / Vercel setup](docs/ENGINE_HUB_VERCEL_SETUP.md)
- [Open-source policy](OPEN_SOURCE_POLICY.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## Current status

This README describes the repository's stack and intended product direction. It is not a claim that every planned community or multiplayer feature is complete or production-ready. Check the current UI, backend schema, deployment, and test results before announcing a feature as live.
