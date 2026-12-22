/**
 * 멘토링 메일. 내용은 mails/ 아래에 종류별로 나뉘어 있고 여기서 한곳으로 모아 내보낸다.
 * 발송 설정 순서는 mails/send.ts 첫머리 설명을 본다.
 */
export { mailEnabled, mailSender, scheduleMails, maybeSchedule, withEffects, send } from "./mails/send";
export type { MailAttachment, MailHold } from "./mails/send";
export { mailParticipant, mailReport } from "./mails/notice";
export { mailNewRequest, mailReceived, mailDecision, mailExtra, mailReminder, mailGroupReminder, buildReminder, buildGroupReminder, mailGroupJoined, mailGroupChanged, mailNewProposal, mailProposalReceived, mailProposalDeclined } from "./mails/booking";
export { buildInvite, mailInvite, previewMail, buildFilesMail, mailFiles, filesMailDefaults } from "./mails/invite";
export type { InviteArgs } from "./mails/invite";
export { mailNewInquiry, mailInquiryReceived, mailEventRequestCancelled, mailEventMentorMatched } from "./mails/inquiry";
export { buildCampaign } from "./mails/campaign";
export type { CampaignOffer } from "./mails/campaign";
export { mailPmfLink, mailPmfRequest, mailPmfAccepted, mailPmfDeclined } from "./mails/pmf";
export { mailCompanyLink } from "./mails/company";
export { mailMentorLogin } from "./mails/mentor-login";
export { mailOrgLink, mailCompanyWelcome, mailSignupRequest, mailProgramInvite, mailProgramNotice, mailOperatorProgramNotice } from "./mails/member";
export type { SignupRequest } from "./mails/member";
export { send as sendMail } from "./mails/send";
export { mailSamples } from "./mails/samples";
export type { MailSample } from "./mails/samples";
