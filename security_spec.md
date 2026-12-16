# ROOTHOLD Security Specification (Firestore Rules Phase 0)

## Data Invariants
1. `users/{userId}` holds private account info (`email` only for verified email providers) and is readable/writable ONLY by the authenticated owner (`request.auth.uid == userId`). No listing is permitted.
2. `bases/{baseId}` stores non-PII cross-platform base snapshots (`commanderName`, `platform`, `nestLevel`, `power`, `rating`, `buildings` <= 240 items, etc.). Only the authenticated owner (`baseId == request.auth.uid`) may create, update, or delete their own base. List queries MUST filter `matchable == true` (or `uid == request.auth.uid`).
3. `raids/{raidId}` records immutable async raid outcomes. Only the authenticated attacker (`attackerUid == request.auth.uid`, `defenderUid != request.auth.uid`, with `exists(/bases/{defenderUid})`) may create a record, using `request.time` for `createdAt`. Only attacker or defender may read it; updates and deletes are unconditionally denied.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated read/write on `/bases/{id}` -> PERMISSION_DENIED.
2. Unverified password/email spoof write (`email_verified == false`, non-anonymous) or anonymous email injection on `/users/{id}` -> PERMISSION_DENIED.
3. Impersonated `uid` on `/bases/{otherUid}` create/update -> PERMISSION_DENIED.
4. Self-raid (`attackerUid == defenderUid`) on `/raids/{id}` -> PERMISSION_DENIED.
5. Orphaned raid targeting non-existent `defenderUid` -> PERMISSION_DENIED.
6. Client-forged `createdAt` / `updatedAt` timestamp (not `request.time`) -> PERMISSION_DENIED.
7. Shadow/ghost field injection (`isAdmin: true`) in `/bases` or `/users` -> PERMISSION_DENIED.
8. Oversized `buildings` array (> 240 items) or oversized `commanderName` (> 32 chars) -> PERMISSION_DENIED.
9. Invalid document ID (`../bad` or >128 chars) -> PERMISSION_DENIED.
10. Cross-user PII read on `/users/{otherUid}` -> PERMISSION_DENIED.
11. Unscoped `list` query on `/raids` without `attackerUid` or `defenderUid` filter -> PERMISSION_DENIED.
12. Mutating or deleting an existing `/raids/{raidId}` document -> PERMISSION_DENIED.
