import type { ReviewResult, SubmissionStatus } from './status';

export type Role = 'member' | 'leader' | 'admin';

export const ROLE_LABEL: Record<Role, string> = {
  member: '크루원',
  leader: '크루장',
  admin: '관리자',
};

export type ID = string;
/** ISO 8601 UTC 문자열. 화면 표시는 항상 Asia/Seoul로 변환한다. */
export type Instant = string;

export interface User {
  id: ID;
  name: string;
  role: Role;
  /** 견본 21: 활동 채널 (예: '유튜브 · 채널 이름'). 선택 칸 */
  channel?: string;
  /** 견본 21 9차: 화면에 보일 닉네임. 없으면 name (선택 칸) */
  nickname?: string;
  /** 견본 21 9차: 프로필 사진 (작게 줄인 JPEG data URL, 선택 칸). 서버가 생기면 파일 저장소 주소로 바꾼다 */
  avatar?: string;
  /** 크루원·크루장의 소속 크루 */
  crewId: ID | null;
  /** 관리자의 담당 크루 */
  managedCrewIds: ID[];
  /* ── 2026-12-08 견본 15: 구글 로그인·가입 (모두 선택 칸. 없으면 이미 가입·승인된 계정) ── */
  /** 구글 이메일 */
  email?: string;
  /** 휴대폰 (운영팀만 봄) */
  phone?: string;
  /** 없으면 'active'. 'pending' = 가입했지만 운영자 승인 전, 'rejected' = 운영자가 거절 */
  status?: AccountStatus;
  signedUpAt?: Instant;
  /** 가입 마무리에서 필수 동의(만 14세·약관·개인정보·제출물 활용)를 한 시각 */
  consentAt?: Instant;
  approvedAt?: Instant;
  approvedBy?: ID;
  /** 승인 안내('…크루에 승인됐어요')를 본 시각 */
  approvalSeenAt?: Instant;
  rejectedAt?: Instant;
  rejectedBy?: ID;
  /* ── 2026-12-08 견본 16: 활동 종료 (선택 칸) ── */
  endedAt?: Instant;
  endedBy?: ID;
  endReason?: EndReason;
  /** 운영자만 보는 메모 */
  endMemo?: string;
  /** 활동 종료 때 대상에서 뺀 (마감 전·제출 전) 미션. 다시 활동하면 되돌린다 */
  endedMissionIds?: ID[];
}

export type EndReason = 'self' | 'inactive' | 'other';
export const END_REASON_LABEL: Record<EndReason, string> = { self: '본인 탈퇴 요청', inactive: '활동 중단(연락 없음 등)', other: '기타' };

/** 'ended' = 운영자가 활동 종료 처리(2026-12-08 견본 16). 기록은 남는다 */
export type AccountStatus = 'active' | 'pending' | 'rejected' | 'ended';

/** 운영자가 미리 등록한 구글 이메일 (2026-12-08 견본 15). 이 이메일로 가입하면 승인 없이 그 크루로 들어간다 */
export interface Registration {
  id: ID;
  email: string;
  crewId: ID;
  role: 'member' | 'leader';
  createdAt: Instant;
  createdBy: ID;
  cancelledAt?: Instant;
}

export interface Crew {
  id: ID;
  name: string;
  /** 크루장. 운영자가 새로 등록한 크루는 크루장을 정하기 전까지 '' (2026-12-08 견본 16) */
  leaderId: ID;
  memberIds: ID[];
  /** 운영자가 화면에서 등록한 크루 (선택 칸) */
  createdAt?: Instant;
  createdBy?: ID;
  /** 대표 카테고리 1개 (v0.6, 선택 필드). 이전 저장값에는 없을 수 있어 crewProfile 로 읽는다 */
  category?: string;
  /** 크루 소개 (사전 등록, 선택 필드). 6-C: 공개 '크루 둘러보기'에 보이며 관리자만 고친다 */
  intro?: string;
  /** 6-C: 활동 키워드 (최대 3개, 관리자만 고친다) */
  keywords?: string[];
}

export type SubmissionFormat = 'text' | 'link';

export interface Mission {
  id: ID;
  crewId: ID;
  title: string;
  criteria: string;
  format: SubmissionFormat;
  dueAt: Instant;
  /** 2026-11-23: 시작일. 이때부터 크루원에게 보이고, 크루장은 이 전까지만 내용을 고칠 수 있다. 없으면(이전 기록) 바로 시작한 미션 */
  startsAt?: Instant;
  /** 예시 데이터의 시연용 기한인지 */
  demoDue: boolean;
  createdBy: ID;
  createdAt: Instant;
  /** 대상자 (E4부터: 등록 뒤 더할 수만 있다) */
  targetIds: ID[];
  /** E4: 크루장이 고친 이력 (오래된 것부터) */
  revisions?: MissionRevision[];
}

/** E4 미션 고치기 한 번: 바뀐 항목의 이전·이후 값과 새로 더한 대상자 */
export interface MissionRevision {
  at: Instant;
  by: ID;
  changes: MissionChange[];
  /** 이번에 더한 대상자 */
  added: ID[];
}

export interface MissionChange {
  field: 'title' | 'criteria' | 'dueAt' | 'startsAt';
  before: string;
  after: string;
}

/** 미션 × 크루원당 결과물 1개. 최초 제출 때 만든다. */
export interface Deliverable {
  id: ID;
  missionId: ID;
  memberId: ID;
  status: Exclude<SubmissionStatus, 'not_submitted'>;
  latestVersionId: ID;
}

export interface SubmissionVersion {
  id: ID;
  deliverableId: ID;
  number: number;
  /** 텍스트 본문 또는 공유 URL */
  content: string;
  description: string;
  /** 2차부터 필수 */
  changeNote: string;
  submittedAt: Instant;
  late: boolean;
  /** 검토 전 수정 (사용자 확정 2026-11-18): 고칠 때마다 고치기 전 내용과 시각. 오래된 것부터 */
  edits?: VersionEdit[];
  /** 시연용 예시 제출물의 가상 커버 이미지 (2026-12-08). 예시 데이터에만 있다 */
  demoCover?: 'galbi';
  /** 함께 낸 파일 (2026-11-23, 최대 3개). 시연용: 이름·크기·형식만 남기고 실제 파일은 저장하지 않는다 */
  files?: SubmittedFile[];
}

/** 파일 정보 (시연용: 실제 파일 내용은 저장하지 않는다) */
export interface SubmittedFile {
  name: string;
  /** 바이트 */
  size: number;
  /** 소문자 확장자 (pdf, docx …) */
  ext: string;
}

/** 검토 대기·마감 전에 같은 차수 안에서 고친 기록. 값은 고치기 전 내용 */
export interface VersionEdit {
  at: Instant;
  content: string;
  description: string;
  changeNote: string;
  files?: SubmittedFile[];
}

/** 크루 프로그램 (2026-11-23): 8주. 주차는 한국 시간 월요일 0시에 시작한다 */
export interface CrewProgram {
  crewId: ID;
  /** 예: 2026 겨울 1기 */
  title: string;
  /** 1주차 시작 (한국 시간 월요일 0시) */
  startsAt: Instant;
  weeks: ProgramWeek[];
}

/** 주차 내용. 비운 항목은 크루원 화면에 보이지 않는다 */
export interface ProgramWeek {
  n: number;
  topic: string;
  goal?: string;
  how?: string;
  criteria?: string[];
  note?: string;
}

/** 크루 자료실 (2026-11-23): 크루장·담당 운영팀이 올린다. 종류 구분 없이 제목·주차만 */
/** 크루 일정 공개 범위: 전체 공개(크루 + 담당 관리자) · 관리자만 · 나만 보기 */
export type CalendarVisibility = 'crew' | 'admin' | 'private';

/** 크루 일정 한 건 (2026-12-18 견본 20). 미션 마감은 저장하지 않고 미션에서 계산한다 */
export interface CalendarEvent {
  id: ID;
  crewId: ID;
  title: string;
  /** 한국 날짜 YYYY-MM-DD */
  day: string;
  /** 한국 시각 HH:MM (선택) */
  time?: string;
  visibility: CalendarVisibility;
  authorId: ID;
  createdAt: Instant;
  /** 마지막으로 고친 시각 (견본 21 8차, 선택 칸) */
  updatedAt?: Instant;
  /** 시연용 예시 일정 */
  demo?: boolean;
}

export interface Material {
  id: ID;
  crewId: ID;
  title: string;
  /** 2026-11-23: 설명 (선택) */
  description?: string;
  /** 파일(최대 2개) 또는 링크. file 은 이전 기록 (파일 1개) */
  files?: SubmittedFile[];
  file?: SubmittedFile;
  url?: string;
  /** 주차 (없으면 공통) */
  week: number | null;
  authorId: ID;
  createdAt: Instant;
  /** 마지막으로 제목·설명·주차를 고친 시각 (판은 그대로) */
  updatedAt?: Instant;
  /** 파일·링크가 바뀌었을 때 이전 판 (오래된 것부터) */
  previous?: { files?: SubmittedFile[]; file?: SubmittedFile; url?: string; authorId: ID; createdAt: Instant }[];
  deletedAt?: Instant;
}

export interface Feedback {
  id: ID;
  deliverableId: ID;
  versionId: ID;
  result: ReviewResult;
  comment: string;
  authorId: ID;
  createdAt: Instant;
}

export interface NotificationExample {
  id: ID;
  /** 알림을 만든 이벤트(피드백) ID. 같은 이벤트로 두 개를 만들지 않는다. */
  eventId: ID;
  kind: 'feedback';
  recipientId: ID;
  missionId: ID;
  deliverableId: ID;
  feedbackId: ID;
  createdAt: Instant;
}

/** 실제 게시물 (F-07). 완료된 결과물당 1개. 날짜는 한국 시간 기준 YYYY-MM-DD */
export interface Post {
  id: ID;
  deliverableId: ID;
  platform: string;
  url: string;
  publishedOn: string;
  createdAt: Instant;
  updatedAt: Instant;
}

/** 성과 관찰 기록. 같은 게시물·같은 확인일은 하나만 둔다. 조회수 null 은 미집계 */
export interface Observation {
  id: ID;
  postId: ID;
  checkedOn: string;
  views: number | null;
  retrospective: string;
  source: 'manual';
  createdAt: Instant;
  updatedAt: Instant;
}

export const PROPOSAL_STATUSES = ['preparing', 'delivered', 'negotiating', 'confirmed', 'on_hold', 'closed'] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];
export const PROPOSAL_STATUS_LABEL: Record<ProposalStatus, string> = {
  preparing: '제안 준비',
  delivered: '제안 전달',
  negotiating: '협의 중',
  confirmed: '진행 확정',
  on_hold: '보류',
  closed: '종료',
};
/** 광고 형식 (6-B, 사용자 결정): 브랜디드 콘텐츠 / 커머스 / 공동구매. 이전 '광고'(ad)는 브랜디드 콘텐츠로 본다 */
export type ProposalKind = 'ad' | 'commerce' | 'group_buy';
export const PROPOSAL_KIND_LABEL: Record<ProposalKind, string> = { ad: '브랜디드 콘텐츠', commerce: '커머스', group_buy: '공동구매' };

export interface ProposalStatusChange {
  /** 최초 등록은 null */
  from: ProposalStatus | null;
  to: ProposalStatus;
  by: ID;
  at: Instant;
}

/** 광고·커머스 제안 이력 (F-09). 관리자 전용. 저장은 발송이 아니다 */
export interface Proposal {
  id: ID;
  creatorId: ID;
  proposedOn: string;
  owner: string;
  kind: ProposalKind;
  brand: string;
  content: string;
  status: ProposalStatus;
  internalMemo: string;
  createdBy: ID;
  createdAt: Instant;
  history: ProposalStatusChange[];
  /** 6-B: 보낸 제안을 수락해 생긴 진행 기록이면 그 제안 ID. 없으면 이전 방식의 기록 */
  offerId?: ID;
}

/**
 * 광고 제안 (6-B, 사용자 결정). 관리자가 크루원 여러 명 또는 크루장 여러 명에게 보낸다 (한 제안에 섞지 않음).
 * 받는 사람별로 수락·거절한다. 실제 진행·계약·정산은 플랫폼 밖. 수락하면 받는 크루원별 진행 기록(Proposal)이 생긴다.
 */
export interface Offer {
  id: ID;
  brand: string;
  product: string;
  category: string;
  description: string;
  format: ProposalKind;
  /** 원 단위 0 이상 정수 */
  price: number;
  /** 희망 업로드 일자 (한국 시간 YYYY-MM-DD) */
  uploadOn: string;
  note: string;
  /** 관리자 내부 메모 (받는 사람에게 보이지 않음) */
  internalMemo?: string;
  recipientType: 'member' | 'leader';
  createdBy: ID;
  createdAt: Instant;
  updatedAt?: Instant;
  /** UI 개선 C: 조건을 고칠 때마다 바뀐 항목을 남긴다. 조건 번호 = 1 + 개수 (선택 칸, 이전 기록에는 없음) */
  revisions?: OfferRevision[];
  cancelledAt?: Instant;
  cancelledBy?: ID;
  /** 크루장 추천으로 보낸 제안이면 원래 제안 */
  sourceOfferId?: ID;
}

export interface OfferRevision {
  at: Instant;
  /** 바뀐 항목 (화면에 보여줄 글자로 저장) */
  changes: { field: string; from: string; to: string }[];
}

export type OfferResponse = 'pending' | 'accepted' | 'declined';
export type DeclineReason = 'schedule' | 'category' | 'price' | 'other';
export const DECLINE_REASON_LABEL: Record<DeclineReason, string> = {
  schedule: '일정이 안 맞아요',
  category: '카테고리가 안 맞아요',
  price: '단가가 맞지 않아요',
  other: '기타',
};

export interface OfferRecipient {
  id: ID;
  offerId: ID;
  userId: ID;
  response: OfferResponse;
  respondedAt?: Instant;
  /** 크루장 대리 응답이면 크루장, 아니면 본인 */
  respondedBy?: ID;
  declineReason?: DeclineReason;
  declineNote?: string;
  /** 크루장 대리 수락 때 진행할 크루원 (0명 이상) */
  proxyMemberIds?: ID[];
  /** 관리자 다시 알림 시각들 */
  reminders: Instant[];
  /** UI 개선 C: 응답한 조건 번호 (1 = 처음 조건) */
  respondedVersion?: number;
  /** 2026-12-08 견본 15: 수락할 때 브랜드에 정보 제공 동의한 시각 */
  brandConsentAt?: Instant;
}

/** 크루장 → 자기 크루원 전달 기록 (실제 전달은 카톡 등 플랫폼 밖) */
export interface OfferForward {
  id: ID;
  offerId: ID;
  leaderId: ID;
  memberIds: ID[];
  channel: string;
  memo: string;
  createdAt: Instant;
}

/** 크루장 → 관리자 추천 (자기 크루원 여러 명). 관리자가 확인한 뒤 보낸다 */
export interface OfferRecommendation {
  id: ID;
  offerId: ID;
  leaderId: ID;
  memberIds: ID[];
  reason: string;
  createdAt: Instant;
  /** 관리자가 이 추천으로 제안을 보낸 크루원 */
  sentMemberIds: ID[];
  archivedAt?: Instant;
}

/** 글 구분 (사용자 결정): 크루장 공지·글·질문, 크루원 글·질문. 'post'(글)는 4단계에서 더한 값이다 */
export type CommunityKind = 'notice' | 'post' | 'question';
export const COMMUNITY_KIND_LABEL: Record<CommunityKind, string> = { notice: '공지', post: '글', question: '질문' };

/** 크루 소통 글 (F-10). 같은 크루에 공개. 관련 미션은 대상자·담당 크루장만 연다 */
export interface CommunityPost {
  id: ID;
  crewId: ID;
  kind: CommunityKind;
  title: string;
  body: string;
  missionId: ID | null;
  authorId: ID;
  createdAt: Instant;
  /** 6-A: QnA 비공개 질문 (작성자·그 크루 크루장·담당 관리자만) */
  private?: boolean;
  /** 6-A: 작성자가 고친 시각 */
  updatedAt?: Instant;
  /** 6-A: 댓글이 있는 글을 지우면 내용 없이 '삭제된 글'로 남긴다 */
  deletedAt?: Instant;
}

export interface CommunityComment {
  id: ID;
  postId: ID;
  authorId: ID;
  body: string;
  createdAt: Instant;
  updatedAt?: Instant;
  deletedAt?: Instant;
}

/** 6-A: 크루장의 마감 임박 재촉 (같은 미션 하루 한 번). 받는 사람의 알림함에만 보인다 */
export interface Nudge {
  id: ID;
  missionId: ID;
  memberIds: ID[];
  sentBy: ID;
  sentOn: string;
  createdAt: Instant;
}

/** 우수 사례 (v0.6 4.5단계, 사용자 결정). 완료 + 게시 기록이 있는 결과물을 크루장·관리자가 지정한다 */
/** 6-C: 우수 사례 공개 동의. 칸이 없는 이전 기록은 동의 대기로 본다 */
export type ShowcaseConsent = 'pending' | 'agreed' | 'declined' | 'withdrawn';
export const SHOWCASE_CONSENT_LABEL: Record<ShowcaseConsent, string> = {
  pending: '동의 대기',
  agreed: '공개 중',
  declined: '공개 안 함',
  withdrawn: '동의 철회',
};

export interface Showcase {
  id: ID;
  deliverableId: ID;
  /** 학습 포인트: 왜 참고할 만한가 (6-C 이전 이름 '한 줄 평'). 크루 로그인 후 우수 사례 페이지에만 보인다 */
  comment: string;
  /** 6-C: 성과 한 줄. 공개 홈 배너에 보이는 홍보용 요약 */
  headline?: string;
  /** 6-C: 크리에이터 공개 동의 */
  consent?: ShowcaseConsent;
  consentAt?: Instant;
  authorId: ID;
  createdAt: Instant;
  /** 2026-12-08 견본 17: 크리에이터가 넣은 실제 게시물 주소 (선택) */
  postUrl?: string;
  /** 시연용 예시 사례의 커버 (세로 숏폼 모양 일러스트, 'galbi' 는 사용자가 준 가상 쇼츠 썸네일). 실제 사례에는 없다 */
  demoCover?: 'food' | 'beauty' | 'galbi';
}

/** 6-C: 관리자 공지. 고른 담당 크루의 크루방과 알림함에 보인다 */
export interface AdminNotice {
  id: ID;
  authorId: ID;
  title: string;
  body: string;
  crewIds: ID[];
  createdAt: Instant;
  /** E3: 마지막으로 고친 시각 (고치면 받는 크루 알림함에 '수정' 알림) */
  updatedAt?: Instant;
  deletedAt?: Instant;
}

/** 수익 기록 (5단계, 사용자 결정): 제안 1건에 금액 하나 + 지급 여부. 관리자만 입력. 정산·지급 처리가 아니다 */
export type PayStatus = 'scheduled' | 'paid';
export const PAY_STATUS_LABEL: Record<PayStatus, string> = { scheduled: '지급 예정', paid: '지급 완료' };
export interface RevenueRecord {
  id: ID;
  proposalId: ID;
  /** 원 단위 0 이상 정수. null 은 미입력 */
  amount: number | null;
  payStatus: PayStatus;
  /** 월별 합계의 기준일 (한국 시간 YYYY-MM-DD) */
  basisOn: string;
  updatedBy: ID;
  updatedAt: Instant;
}

/** 성과 기록 요청 (5단계): 크루장 → 크루원 알림함. 같은 결과물에 하루 한 번 */
export interface RecordRequest {
  id: ID;
  deliverableId: ID;
  memberId: ID;
  requestedBy: ID;
  /** 요청한 날 (한국 시간 YYYY-MM-DD) */
  requestedOn: string;
  createdAt: Instant;
}

/** D: 전체 크루 게시판 (로그인한 크루 구성원·관리자). 신고 사유 (운영 정책 2장 금지 행위) */
export type ReportReason = 'abuse' | 'hate' | 'harmful' | 'spam' | 'privacy' | 'copyright' | 'other';
export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  abuse: '욕설·비방',
  hate: '혐오·차별',
  harmful: '음란·유해',
  spam: '광고·도배',
  privacy: '개인정보 침해',
  copyright: '저작권 침해',
  other: '기타',
};

/** 관리자 숨김: 작성자에게 사유를 알린다 */
export interface Hidden {
  at: Instant;
  by: ID;
  reason: ReportReason;
  note: string;
}

export interface GlobalPost {
  id: ID;
  authorId: ID;
  title: string;
  body: string;
  /** '질문이에요' 표시 (말머리 대신, 사용자 결정) */
  question: boolean;
  createdAt: Instant;
  updatedAt?: Instant;
  deletedAt?: Instant;
  hidden?: Hidden;
}

export interface GlobalComment {
  id: ID;
  postId: ID;
  authorId: ID;
  body: string;
  createdAt: Instant;
  deletedAt?: Instant;
  hidden?: Hidden;
}

export interface Report {
  id: ID;
  targetType: 'post' | 'comment';
  targetId: ID;
  reporterId: ID;
  reason: ReportReason;
  note: string;
  createdAt: Instant;
  resolvedAt?: Instant;
  resolvedBy?: ID;
  resolution?: 'hidden' | 'dismissed';
}

export interface AppData {
  /** 최초 실행·초기화 시각. 새로고침 때 바뀌지 않는다. */
  seededAt: Instant;
  users: User[];
  crews: Crew[];
  missions: Mission[];
  deliverables: Deliverable[];
  versions: SubmissionVersion[];
  feedbacks: Feedback[];
  notifications: NotificationExample[];
  posts: Post[];
  observations: Observation[];
  proposals: Proposal[];
  communityPosts: CommunityPost[];
  comments: CommunityComment[];
  /** 우수 사례 (v4) */
  showcases: Showcase[];
  /** 사용자별 알림함을 마지막으로 연 시각 (v4). 알림 자체는 기록에서 계산한다 */
  readMarks: Record<ID, Instant>;
  /** 수익 기록 (v5) */
  revenues: RevenueRecord[];
  /** 성과 기록 요청 (v5) */
  recordRequests: RecordRequest[];
  /** 마감 임박 재촉 (v6) */
  nudges: Nudge[];
  /** 광고 제안 (v7) */
  offers: Offer[];
  offerRecipients: OfferRecipient[];
  offerForwards: OfferForward[];
  offerRecommendations: OfferRecommendation[];
  /** 관리자 공지 (v8) */
  adminNotices: AdminNotice[];
  /** 전체 크루 게시판 (v9) */
  globalPosts: GlobalPost[];
  globalComments: GlobalComment[];
  reports: Report[];
  /** 전체 게시판 운영 정책에 동의한 시각 (사용자별, 첫 글을 쓸 때) */
  boardConsents: Record<ID, Instant>;
  /** 크루 프로그램·주차 (2026-11-23, 선택 칸: 없으면 화면에서 기본값을 만든다) */
  programs?: CrewProgram[];
  /** 크루 자료실 (2026-11-23, 선택 칸) */
  materials?: Material[];
  /** 운영자가 미리 등록한 구글 이메일 (2026-12-08, 선택 칸) */
  registrations?: Registration[];
  /** 크루 일정 (2026-12-18 견본 20, 선택 칸) */
  calendarEvents?: CalendarEvent[];
  /** 견본 21: 주차별 출석 (선택 칸) */
  attendance?: AttendanceRecord[];
  /** ID 생성용 증가 번호 */
  seq: number;
}

/** 견본 21: 크루장이 남기는 주차별 출석. 크루원마다 참석·불참 */
export interface AttendanceRecord {
  id: ID;
  crewId: ID;
  week: number;
  /** 모임 날짜 (한국 시간 YYYY-MM-DD, 선택) */
  meetingOn?: string;
  marks: Record<ID, 'present' | 'absent'>;
  updatedBy: ID;
  updatedAt: Instant;
  demo?: boolean;
}
