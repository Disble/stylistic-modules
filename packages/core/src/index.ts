export { MAX_CHUNK_SIZE } from './chunk/chunk.constants'
export { splitIntoChunks } from './chunk/chunk'
export type { ChunkPiece } from './chunk/chunk.types'

export { buildAnalysisText } from './analysisText/analysisText'
export type { SourceParagraph, AnalysisText, Span } from './analysisText/analysisText.types'

export {
  EMPTY_ANCHOR_MESSAGE,
  NOT_FOUND_MESSAGE,
  AMBIGUOUS_MESSAGE,
  CONFLICT_MESSAGE,
  UNSUPPORTED_PARAGRAPH_EDIT_MESSAGE
} from './address/address.constants'
export { addressText } from './address/address'
export type { AddressableSuggestion, AddressFailureReason, AddressFailureStage, AddressOutcome, Placed, Refused } from './address/address.types'

export {
  APPLY_FAILURE_MESSAGE_MAX_LENGTH,
  APPLY_FAILURE_LABEL_MAX_LENGTH,
  APPLY_FAILURE_APPLIED_BEFORE_MAX_COUNT,
  APPLY_FAILURE_UNKNOWN_LABEL
} from './diagnostics/diagnostics.constants'
export { toReportedReason, reportedStage, buildApplyFailureBody } from './diagnostics/diagnostics'
export type { ApplyFailureBody, ApplyFailureHost, ApplyFailureReport, ReportedApplyFailureReason, ReportedApplyFailureStage } from './diagnostics/diagnostics.types'

export {
  PROFILES,
  DEFAULT_PROFILE,
  CORRECTION_INSTRUCTIONS_MAX_LENGTH,
  ANALYSIS_PROFILE_STORAGE_KEY,
  APPLY_FAILURE_REPORTING_STORAGE_KEY,
  WORD_COMMENTS_STORAGE_KEY,
  SWITCH_ON,
  SWITCH_OFF,
  SWITCH_DEFAULT
} from './preferences/preferences.constants'
export type { AnalysisProfileId } from './preferences/preferences.constants'

export { KNOWN_CATEGORIES } from './categories/categories.constants'

export { NO_RESULTS_FILTER, RESULTS_FILTER_STATES } from './resultsFilter/resultsFilter.constants'
export {
  toggleResultsFilterCategory,
  toggleResultsFilterState,
  clearResultsFilterGroup,
  countSelectedResultsFilters,
  matchesResultsFilter,
  countResultsFilters
} from './resultsFilter/resultsFilter'
export type {
  ResultsFilterState,
  ResultsFilterGroup,
  ResultsFilterSelection,
  ResultsFilterCard,
  ResultsFilterCounts
} from './resultsFilter/resultsFilter.types'

export { markdownFormatting } from './formatting/formatting'
export type { MarkdownFormatting } from './formatting/formatting'

export { DOCUMENT_UUID_SETTINGS_KEY, UUID_PATTERN, STYLISTIC_TAG_PREFIX } from './identity/identity.constants'
export { suggestionTag } from './identity/identity'

export { InquirySession, inquiryExcerpt } from './inquirySession/inquirySession'
export type { ReadInquiryDocument, InquirySessionOptions } from './inquirySession/inquirySession'
export {
  inquiryActivityLabel,
  inquiryDuration,
  inquiryStepDetail,
  inquiryStepLabel,
  inquiryStepsFromActivity,
  inquiryStepsSummary,
  splitCitations
} from './inquirySession/inquirySession.helpers'
export {
  INQUIRY_CONTINUITY_COPY,
  inquiryAttemptSummary,
  inquiryCutStepLabel,
  inquiryInterruptedAnnouncement,
  inquiryModelGroups,
  inquiryNotice,
  inquiryRetryWillUseAnnouncement,
  inquiryTitleLine
} from './inquirySession/inquirySession.notice'
export type { InquiryModelChoice, InquiryModelGroup, InquiryNotice, InquiryNoticeAction } from './inquirySession/inquirySession.notice'
export type {
  AskInquiry,
  InquiryActivity,
  InquiryAlternative,
  InquiryAlternatives,
  InquiryAnswerPart,
  InquiryAttempt,
  InquiryAvailability,
  InquiryDetailPair,
  InquiryFailure,
  InquiryFailureKind,
  InquiryHistoryItem,
  InquiryModel,
  InquiryModelOption,
  InquiryProgress,
  InquiryReply,
  InquirySentContext,
  InquirySource,
  InquiryStep,
  InquiryStepKind,
  InquiryStepState,
  InquiryTurn
} from './inquirySession/inquirySession.types'
export { wordChangeSegments } from './wordChanges/wordChanges'
export type { WordChangeSegment } from './wordChanges/wordChanges.types'
export { captureEditorialInquiry, sameInquiryCard } from './editorialInquiry/editorialInquiry'
export { INQUIRY_SURROUNDING_MAX_LENGTH, inquirySurrounding } from './editorialInquiry/inquirySurrounding'
export type { EditorialInquiry, InquiryCard, InquiryDocument, InquiryDocumentPlace } from './editorialInquiry/editorialInquiry.types'
export type { ProposalOrigin, UpdateOutcome } from './suggestionUpdate/suggestionUpdate.types'

export { escapeText, parseXml, serialize } from './wordOoxml/xml/xml'
export { W } from './wordOoxml/package/package.constants'
export { bodyOf, buildPackage } from './wordOoxml/package/package'
export { isElement, isW, childrenW } from './wordOoxml/dom/dom.helpers'
export { UnsupportedContent } from './wordOoxml/unsupportedContent/unsupportedContent'
export { resolve, changesIn } from './wordOoxml/resolve/resolve'
export { replaceTracked, formatTracked, commentOn, commentAt } from './wordOoxml/revise/revise'
export type { Meta } from './wordOoxml/revise/revise.types'
export { updatedProposalPackage } from './wordOoxml/updateProposal/updateProposal'
export type { ProposalComment, ProposalUpdateInput } from './wordOoxml/updateProposal/updateProposal.types'
