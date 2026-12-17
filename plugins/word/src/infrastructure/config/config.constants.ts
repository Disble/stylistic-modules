/**
 * Application constants for the Stylistic add-in.
 *
 * All configurable values live here as named exports. No UI-facing settings —
 * these are internal defaults that control host storage, text chunking,
 * and Word API batching.
 *
 * @module config
 */

import { PROFILES } from "@stylistic/core";
import type { Profile } from "../../domain/Profile.types";

// ---------------------------------------------------------------------------
// Host Storage Keys
// ---------------------------------------------------------------------------

// The keys and the content-control tag prefix are shared with the legacy add-in (`@stylistic/core`):
// the analysis profile and the two `on` / `off` switches live in OfficeRuntime.storage, and the stable
// Word document UUID in the document settings.
export {
  ANALYSIS_PROFILE_STORAGE_KEY,
  APPLY_FAILURE_REPORTING_STORAGE_KEY,
  DOCUMENT_UUID_SETTINGS_KEY,
  STYLISTIC_TAG_PREFIX,
  WORD_COMMENTS_STORAGE_KEY,
} from "@stylistic/core";

// ---------------------------------------------------------------------------
// Text Chunking
// ---------------------------------------------------------------------------

/**
 * Maximum character count per chunk sent to the workflow (shared with the legacy add-in).
 * Paragraphs are accumulated until this limit is reached.
 * A single paragraph exceeding this size is sent as-is.
 */
export { MAX_CHUNK_SIZE as DEFAULT_MAX_CHUNK_SIZE } from "@stylistic/core";

// ---------------------------------------------------------------------------
// Polling
// ---------------------------------------------------------------------------

/** Delay (ms) between reads of an analysis that is still running. */
export const POLL_INTERVAL_MS = 1_000;

// ---------------------------------------------------------------------------
// Word Artifact Identity
// ---------------------------------------------------------------------------

/** Tag prefix for external operational wrappers that own replace resolution scope. */
export const STYLISTIC_OPERATIONAL_WRAPPER_TAG_PREFIX = "stylistic-operational-wrapper:";

/**
 * Storage marker for Content Control title metadata used by operational-wrapper
 * replace identities. The historical literal is kept as the persisted document
 * marker only; the JSON payload version (`operational-wrapper-v1`) is the active
 * identity contract, and no legacy resolution branch is attached to this prefix.
 */
export const STYLISTIC_IDENTITY_TITLE_PREFIX = "stylistic-meta-v2:";

// ---------------------------------------------------------------------------
// Default Profiles
// ---------------------------------------------------------------------------

/**
 * Fallback analysis profiles shown in the dropdown when the backend
 * is unavailable or does not provide its own profile list.
 */
export const DEFAULT_PROFILES: Profile[] = [...PROFILES];
