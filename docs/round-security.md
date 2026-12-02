# Round ownership and finalization

New rounds started by the updated app create a server-side session. Its creator comes from auth.uid(), never the browser's claimed owner. The session is separate from historical round records and stores the current draft. Session updates are serialized; only its creator or an active database administrator can write. Hole confirmations leave status draft. Final saving writes the existing gross/game results unchanged, then marks the session finished. Score and snapshot writes linked to a finished session are rejected in database triggers, including direct API requests.

Existing round records have a null security_session_id. This release does not backfill, recalculate, rename, delete or lock them. Existing local drafts remain on their previous path. Existing accounts and roles are not modified. Game calculators are unchanged.

The new draft and audit tables are in a non-exposed schema. User-facing RPC wrappers call a private authorization function. The server independently checks identity and role on every call. Audit entries contain actor, time, prior/new score/putt values or saved-row corrections. Only admins can inspect audit entries. Ordinary users can inspect only their own sessions.

Admins can inspect new saved rounds through 記分權限與紀錄 in the round library, reopen the security lock, and relock it. Reopening changes authorization only, never scores or game results. This panel does not introduce a historical-score editor or recalculate handicap history. Do not claim the entire commercial security plan is finished: legacy rounds and older app clients remain on their prior behavior, and anti-abuse, backup/restore, broader access reviews and stricter correction workflows remain separate work.

Tests: round-security-db.test.mjs exercises authorization, immutable identity, finalization, idempotent finish, administrator reopen, audit and legacy preservation in PGlite. round-security-client.test.mjs tests assignment/queue/lock and legacy compatibility. round-security-save.test.mjs executes the app's actual save function for each of the four game modes with mocked persistence and checks finalization after score/snapshot saving.

## Reliable saves (new rounds started after this update)

New drafts carry reliableSaveVersion=1. At the first final-save attempt, the browser freezes and persists a complete saveEnvelope before sending it. The existing gross, putt, score-classification, battle and game-snapshot values are used; game calculators are unchanged. Subsequent retries reuse the envelope exactly, including its played-at time and snapshot IDs. Pending submissions cannot be edited or cancelled until confirmed.

fortis_save_round executes all final-save writes and the security lock in one PostgreSQL transaction. A private receipt keyed by the security session stores a payload hash and final round ID. The session row lock serializes duplicate submissions. A matching retry returns that receipt; a different payload or another caller is rejected. A failure rolls back scores, handicap/history updates, snapshots and locking together. Only a confirmed receipt allows the client to clear the draft. The completed awards overlay confirms the full save. There is no fallback from this path to separate legacy writes.

Already-started legacy/protected drafts retain their earlier save path. Previously saved data is not reconciled or rewritten automatically. The separate Cross Group save workflow is unchanged. The new RPC rejects sessions with an existing partially saved legacy record so those records are preserved for explicit reconciliation.
