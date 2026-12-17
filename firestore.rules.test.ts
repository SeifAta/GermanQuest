/**
 * Security Rules Specification Verification Suite for DeutschQuest.
 * Validates the 12 Dirty Dozen adversarial payloads against firestore.rules.
 */
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated profile read', path: '/users/u1', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Cross-user profile read (PII)', path: '/users/u1', op: 'get', actor: 'u2', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified email write', path: '/users/u1', op: 'create', emailVerified: false, expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Identity spoofing uid', path: '/users/u1', op: 'create', payload: { uid: 'u2' }, expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Shadow field injection', path: '/users/u1', op: 'create', payload: { isAdmin: true }, expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Client-forged timestamp', path: '/users/u1', op: 'create', payload: { createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Orphaned subcollection write', path: '/users/u1/lessons/l1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'ID poisoning', path: '/users/u1/vocab/bad!id', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Immutable field mutation', path: '/users/u1/mistakes/m1', op: 'update', payload: { userId: 'u2' }, expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Oversized string payload', path: '/users/u1/lessons/l1', op: 'create', payload: { rawExcerptLength: 9000 }, expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Array limit overflow', path: '/users/u1', op: 'update', payload: { earnedBadgesLength: 50 }, expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Cross-user list scraping', path: '/users/u1/mistakes', op: 'list', actor: 'u2', expected: 'PERMISSION_DENIED' },
];
