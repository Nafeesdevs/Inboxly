export * from "./pure";
export * from "./audit";
export * from "./mailboxes";
export * from "./queue";
export * from "./insights";
export { syncContacts, upsertContact, resolveRecipients, knownContactEmails } from "./contacts/service";
export { getStyleContext, learnFromSentDraft, storeStyleExample } from "./learning/style";
export { createUpload, getUserUploads } from "./files/uploads";
export { getStorage } from "./files/storage";
export { extractText, detectKind, MAX_UPLOAD_BYTES } from "./files/extract";
export { runFactLock } from "./factlock/run";
export {
  processCommand,
  answerClarification,
  updateDraftContent,
  decideClaim,
  approveDraft,
  undoSend,
  cancelDraft,
  regenerateDraft,
  rewriteDraft,
  verifyAndGuard,
  UserFacingError,
  type PipelineResult,
  type ClarificationQuestion,
} from "./pipeline/run";
export { performSend, markSendDead, sweepStuckSends, PermanentSendError, type SendOutcome } from "./send/send";
export { checkFollowup } from "./send/followup";
export { disconnectMailbox, deleteAccountEverything, purgeExpiredUploads, type DeletionReceipt } from "./account/killswitch";
export { upsertUserFromLogin, getUserById, updateUserSettings, createDemoAccount } from "./account/users";
export {
  handleTelegramUpdate,
  createLinkCode,
  unlinkTelegram,
  telegramChatsFor,
  telegramConfigured,
  telegramMode,
  telegramWebhookSecret,
  registerTelegramWebhook,
  telegramBotUsername,
  runTelegramPolling,
  sendTelegram,
  type TgUpdate,
} from "./channels/telegram";
export { listTemplates, saveTemplate, deleteTemplate, runTemplate, runDueTemplates, type TemplateInput } from "./templates/service";
export { computeNextRun, expandTemplate, describeSchedule, PRESET_TEMPLATES, type ScheduleKind } from "./templates/schedule";
export { getInboxSummary, getSmartReplies, createReplyDraft, canReadInbox, isSuspiciousEmail, type InboxSummary, type InboxItem } from "./inbox/service";
