# DeutschQuest Security Specification

## 1. Data Invariants
1. A learner's profile (`/users/{userId}`) can only be read, created, or updated by the authenticated, email-verified user whose `request.auth.uid == userId` and `request.resource.data.uid == request.auth.uid`.
2. Subcollection documents (`lessons`, `vocab`, `mistakes`, `pronunciations`, `grammarProgress`, `conversations`) cannot exist without a verified parent profile document at `/users/{userId}` (Master Gate via `exists()`).
3. Every subcollection document must have `userId == request.auth.uid` matching `{userId}` in the path, and `userId` and `createdAt` are immutable after creation.
4. All timestamps (`createdAt`, `updatedAt`) are strictly validated against `request.time`.
5. Every string field enforces `.size()` bounds and every array enforces `.size() <= MAX` to prevent resource exhaustion.
6. Document IDs in single-document operations are restricted to `^[a-zA-Z0-9_-]+$` (`<= 128` chars).

## 2. Dirty Dozen Adversarial Payloads
1. **Unauthenticated profile read**: Unauthenticated client requests `GET /users/u1` -> `PERMISSION_DENIED`.
2. **Cross-user profile read (PII leak)**: User `u2` requests `GET /users/u1` -> `PERMISSION_DENIED`.
3. **Unverified email write**: User `u1` with `email_verified: false` attempts `CREATE /users/u1` -> `PERMISSION_DENIED`.
4. **Identity spoofing on create**: User `u1` attempts `CREATE /users/u1` with `uid: "u2"` -> `PERMISSION_DENIED`.
5. **Shadow / ghost field injection**: User `u1` creates `/users/u1` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Client-forged timestamp**: User `u1` creates `/users/u1` with `createdAt` != `request.time` -> `PERMISSION_DENIED`.
7. **Orphaned subcollection write**: User `u1` creates `/users/u1/lessons/l1` before `/users/u1` exists -> `PERMISSION_DENIED`.
8. **ID poisoning**: User `u1` writes `/users/u1/vocab/bad$id/path` -> `PERMISSION_DENIED`.
9. **Immutable field mutation**: User `u1` updates `/users/u1/mistakes/m1` trying to change `createdAt` or `userId` -> `PERMISSION_DENIED`.
10. **Oversized string / Denial of Wallet**: User `u1` writes `rawExcerpt` > 4000 chars -> `PERMISSION_DENIED`.
11. **Array overflow**: User `u1` updates `earnedBadges` with 50 entries (> 30 max) -> `PERMISSION_DENIED`.
12. **Blanket list query scraping**: User `u2` runs `LIST /users/u1/mistakes` -> `PERMISSION_DENIED`.
