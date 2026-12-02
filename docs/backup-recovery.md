# Application-data backups and recovery checks

Admin > 系統狀態與備份 now downloads a consistent version-2 application-data export using fortis_export_backup. The server independently checks the current database admin role. The export includes shared golf/course/player/round data, profile mappings, competition data, scoring sessions, audit entries and save receipts. Each table includes typed columns, canonical JSON text, row count and checksum. This is a manual export, not an automatic recurring backup.

Coverage deliberately excludes Auth passwords/sessions, other users' private personal-finance records, Storage photo/video bytes, and the rebuildable sync journal. It is an application-data backup, not a full hosted-project disaster-recovery image. Restoring into a new Supabase project also needs the matching schema/policies/functions from source migrations, Auth user identities and separately backed-up Storage objects. Platform-managed full database backup availability must be checked in the Supabase dashboard; it is not claimed by this feature.

The former direct browser upsert restore is replaced with read-only verification. Selecting a file checks its coverage/structure and server-side canonical checksums; no production records are written. A checksum is an integrity check, not a signature proving provenance.

For an isolated typed logical restore rehearsal:

    node scripts/maintenance/verify-backup.mjs BACKUP.json REPORT.json

This script only creates an in-memory PGlite database. It validates column types, restores every exported row, and compares row counts and canonical checksums. It does not connect to production, recreate full hosted Auth/Storage, or overwrite records. A real production recovery requires a separately reviewed restore plan, an independent current backup, a staging rehearsal with the matching schema, and the owner's explicit authorization for the exact recovery. Preserve IDs, restore dependencies in order, reset sequences, restore policies and guards, and rebuild the incremental-sync cursor/journal boundary before reconnecting clients. Never replay score-calculation or handicap-update logic during recovery.

On 2026-12-02, the exported snapshot had 22 tables and 6,231 rows; all table checks passed an isolated typed restore rehearsal. No existing accounts, rounds, scores, game formulas or roles were changed.
