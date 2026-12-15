# Phase 3 — Online Multiplayer & Fair Play

## Goal

Deliver reliable human-vs-human chess with server-authoritative game state. The browser may render the board and submit a move request, but it must never decide whose turn it is, whether a move is legal, the result, the rating change, or the winner.

## Repository and database findings (2026-12-16)

- The project is Next.js 15 / React 19 and uses the Supabase browser client in `lib/supabase.ts`.
- `chess.js` is already installed and can validate legal moves on a trusted server runtime.
- The existing `games` table stores player IDs, status, result, PGN, time control, rated flag, and timestamps. It does not currently store an authoritative FEN, ply count, turn, clocks, or a per-move event log.
- The existing `challenges` table stores challenger, challenged player, status, time control, rated flag, creation and expiry timestamps.
- The current practice page is a browser-only Stockfish game. It is not a human multiplayer implementation.
- Do not reuse client-controlled practice state for rated games.
- Do not expose a Supabase service-role key in any `NEXT_PUBLIC_*` variable or browser bundle.

## Delivery sequence

### 3.1 Matchmaking and challenge lifecycle
- Validate challenge sender and recipient on the server/database.
- Only the challenged player can accept or decline.
- Prevent self-challenges, duplicate pending challenges, and expired challenge acceptance.
- Create one game exactly once when a challenge is accepted.
- Support casual and rated time controls from a server-side allowlist.
- Add a waiting-room / incoming-challenge UI and realtime updates.

### 3.2 Authoritative game service
- Use a trusted server endpoint or database RPC boundary.
- Authenticate every request and verify the caller is one of the two players.
- Lock the game row during move processing to prevent simultaneous-turn races.
- Load authoritative FEN, verify expected ply/version, validate move with chess.js, and persist new FEN + move event atomically.
- Derive checkmate, stalemate, draw, resignation, timeout and completion on the server.
- Enforce clocks from server timestamps; never trust browser-submitted remaining time.
- Keep a move-event log sufficient to reconstruct PGN and audit disputes.

### 3.3 Ratings and game history
- Calculate rating changes only once when a game transitions from in-progress to completed.
- Make result finalization idempotent.
- Record pre-game and post-game ratings.
- Do not allow clients to directly update ratings, game results, or opponent IDs.

### 3.4 Fair-play foundations
- Store reports and review states separately from public profile data.
- Collect game-level evidence such as move timings and engine comparison summaries.
- Use statistical signals across multiple games; a single strong move is not proof.
- Require human review before sanctions and provide an appeal path.
- Do not claim perfect detection of external engines.

## Acceptance tests before rated launch

- Two independent accounts can challenge, accept, and enter the same game.
- Only the challenged account can accept or decline.
- A third account cannot view or mutate the game.
- Out-of-turn, illegal, stale-version, and duplicate moves are rejected.
- Two simultaneous move requests cannot both advance the same ply.
- Refreshing either browser restores the same authoritative position.
- Checkmate, draw, resignation and timeout finalize exactly once.
- A client cannot submit an arbitrary winner, result, rating, FEN, or clock value.
- Realtime disconnect and reconnect recover from persisted state.
- RLS / function grants are reviewed and Supabase security advisors are checked.

## Current status

Planning and repository/schema inspection only. No multiplayer code or schema has been deployed by this document. Phase 3 must not be advertised as live until the acceptance tests above pass.
