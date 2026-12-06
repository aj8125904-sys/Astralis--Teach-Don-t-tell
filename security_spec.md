# Security Specification — Yugaantar Teach Firestore Rules

## 1. Data Invariants
1. **Strict Owner Isolation (PII Protection)**: `/users/{userId}` stores `email` and `displayName`. Only the verified authenticated owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) can read or write their profile. Zero blanket `isSignedIn()` reads or collection-level list queries are permitted on `/users`.
2. **Master Gate on Subcollections**: Every write/read in `/users/{userId}/history/{eventId}` and `/users/{userId}/tutorMessages/{messageId}` verifies that the parent `/users/{userId}` profile document exists and belongs to `request.auth.uid`.
3. **Immutable Ownership & Temporal Integrity**: `uid` and `createdAt` are immutable after document creation. `createdAt` on create and `updatedAt` on update must equal `request.time`.
4. **Strict Key Allowlists & Size Caps**: All strings enforce `.size()` upper bounds matching `firebase-blueprint.json`. All arrays (`completedLessons`, `earnedBadges`, `flashcardsReviewed`, `followUps`) enforce strict `.size() <= MAX` bounds and first-element type validation.
5. **Path ID Hardening**: All single-document path IDs (`userId`, `eventId`, `messageId`) must pass `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, length `<= 128`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Anonymous `get` on `/users/alice` -> DENIED.
2. **Cross-User PII Read**: User `bob` reads `/users/alice` -> DENIED.
3. **Collection Scrape**: Authenticated `list` on `/users` -> DENIED.
4. **Unverified Email Write**: User with `email_verified: false` attempts `create` on `/users/alice` -> DENIED.
5. **Identity Spoofing**: User `bob` creates `/users/bob` with `{ uid: "alice", ... }` -> DENIED.
6. **Shadow Field Injection**: User `alice` creates `/users/alice` with extra ghost field `isAdmin: true` -> DENIED.
7. **Immutable Field Mutation**: User `alice` updates `createdAt` or `uid` on `/users/alice` -> DENIED.
8. **Client Timestamp Forgery**: User `alice` sets `updatedAt` to a past client timestamp instead of `request.time` -> DENIED.
9. **String Overflow (Denial of Wallet)**: User `alice` sends a 500-char `displayName` (`> 80`) or 10KB `content` (`> 4000`) -> DENIED.
10. **Array Overflow / Type Poisoning**: User `alice` writes 100 items into `earnedBadges` (`> 20`) or writes `[123]` instead of strings -> DENIED.
11. **Orphaned Subcollection Write**: User `alice` creates `/users/alice/history/evt1` when `/users/alice` does not exist -> DENIED.
12. **Poisoned Path ID**: User `alice` attempts `create` at `/users/alice/history/bad$$id!@#` -> DENIED.
