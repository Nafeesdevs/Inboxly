/**
 * Pure, I/O-free building blocks. Safe to import in tests, evals and the browser.
 */
export { runFirewall, domainOf, type FirewallInput, type FirewallResult } from "./firewall/firewall";
export { scanPii, verhoeffValid, luhnValid, type PiiHit } from "./firewall/pii";
export { verifyClaims, normalizeForMatch, contentTokens, type VerifiedClaim } from "./factlock/verify";
export { resolveMention, resolveWithProvenance, scoreContact, buildSearchBlob, type ContactLike, type MentionResolution } from "./contacts/match";
export { transliterate, phoneticKey, trigramSimilarity } from "./contacts/transliterate";
export { enforceAmbiguities } from "./pipeline/ambiguity";
export { assertTransition, canTransition, IllegalTransitionError, EDITABLE_STATES } from "./pipeline/state";
export { analyzeEdit, deriveRules, findSignoff, type EditAnalysis, type DerivedRule } from "./learning/learn";
export { embedText, cosine, EMBEDDING_DIMS } from "./learning/embed";
export { selectFileContent } from "./files/select";
export { buildSources } from "./factlock/run";
export { computeNextRun, expandTemplate, describeSchedule } from "./templates/schedule";
