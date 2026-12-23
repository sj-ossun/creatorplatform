import { demoAttendance } from '../domain/attendance';
/**
 * 재현 가능한 예시 데이터 (명세 7.1).
 * 최초 실행 또는 명시적 초기화에서만 호출한다. 렌더링·새로고침에서 다시 만들지 않는다.
 * 모두 가상 인물이며 실제 계정·수익 자료가 아니다.
 */
import { CREW_PRESETS } from '../domain/crewProfile';
import { defaultWeeks, kstWeekStart } from '../domain/program';
import { todayKst } from '../domain/time';
import type { AppData, CalendarEvent, Instant } from '../domain/types';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export function createSeed(now: Instant = new Date().toISOString()): AppData {
  const base = createBaseSeed(now);
  // 견본 21: 예시 출석·채널
  return { ...base, attendance: demoAttendance(base, now), users: base.users.map((u) => (DEMO_CHANNEL[u.id] ? { ...u, channel: DEMO_CHANNEL[u.id] } : u)) };
}

function createBaseSeed(now: Instant): AppData {
  const t = new Date(now).getTime();
  const at = (offsetMs: number) => new Date(t + offsetMs).toISOString();

  return {
    seededAt: now,
    seq: 100,
    crews: [
      {
        id: 'crew-food',
        name: '푸드 A',
        leaderId: 'user-jihun',
        memberIds: ['user-jihun', 'user-minji', 'user-junho', 'user-haneul'],
        category: CREW_PRESETS['crew-food'].category,
        intro: CREW_PRESETS['crew-food'].intro,
      },
      {
        id: 'crew-beauty',
        name: '뷰티 B',
        leaderId: 'user-yujin',
        memberIds: ['user-yujin', 'user-sora', 'user-yuna'],
        category: CREW_PRESETS['crew-beauty'].category,
        intro: CREW_PRESETS['crew-beauty'].intro,
      },
    ],
    users: [
      { id: 'user-minji', name: '민지', role: 'member', crewId: 'crew-food', email: 'minji.creator@gmail.com', managedCrewIds: [] },
      { id: 'user-junho', name: '준호', role: 'member', crewId: 'crew-food', email: 'junho.food@gmail.com', managedCrewIds: [] },
      { id: 'user-haneul', name: '하늘', role: 'member', crewId: 'crew-food', email: 'haneul.eats@gmail.com', managedCrewIds: [] },
      { id: 'user-sora', name: '소라', role: 'member', crewId: 'crew-beauty', email: 'sora.beauty@gmail.com', managedCrewIds: [] },
      { id: 'user-yuna', name: '유나', role: 'member', crewId: 'crew-beauty', email: 'yuna.makeup@gmail.com', managedCrewIds: [] },
      { id: 'user-jihun', name: '지훈', role: 'leader', crewId: 'crew-food', email: 'jihun.leader@gmail.com', managedCrewIds: [] },
      { id: 'user-yujin', name: '유진', role: 'leader', crewId: 'crew-beauty', email: 'yujin.leader@gmail.com', managedCrewIds: [] },
      { id: 'user-seoyeon', name: '서연', role: 'admin', crewId: null, email: 'seoyeon.ops@gmail.com', managedCrewIds: ['crew-food', 'crew-beauty'] },
      // 2026-12-08 견본 15: 구글로 가입했지만 아직 크루가 없는 예시 계정(승인 대기, 시연용)
      { id: 'user-hayun', name: '하윤', role: 'member', crewId: null, email: 'hayun.vlog@gmail.com', status: 'pending', signedUpAt: at(-1 * DAY - 5 * HOUR), managedCrewIds: [] },
    ],
    missions: [
      {
        id: 'mission-food-1',
        crewId: 'crew-food',
        title: '동네 맛집 첫 장면 숏폼',
        criteria:
          '목표: 첫 3초 안에 대표 메뉴가 보이는 60초 이내 숏폼을 만든다.\n제출 기준: 첫 장면에 메뉴가 보일 것, 가게 이름과 위치를 자막으로 넣을 것, 검토용 영상 공유 링크로 제출할 것.',
        format: 'link',
        // 시연용 기한: 생성 기준 시각보다 이전
        dueAt: at(-1 * DAY),
        demoDue: true,
        createdBy: 'user-jihun',
        createdAt: at(-7 * DAY),
        targetIds: ['user-minji', 'user-junho', 'user-haneul'],
      },
      {
        id: 'mission-beauty-1',
        crewId: 'crew-beauty',
        title: '데일리 메이크업 60초 릴스',
        criteria:
          '목표: 출근 전 10분 메이크업 과정을 60초 릴스로 정리한다.\n제출 기준: 사용 제품을 자막으로 표시할 것, 마지막 장면에 완성 모습을 보여줄 것, 검토용 영상 공유 링크로 제출할 것.',
        format: 'link',
        dueAt: at(-1 * DAY),
        demoDue: true,
        createdBy: 'user-yujin',
        createdAt: at(-7 * DAY),
        targetIds: ['user-sora', 'user-yuna'],
      },
    ],
    deliverables: [
      { id: 'deliverable-junho', missionId: 'mission-food-1', memberId: 'user-junho', status: 'completed', latestVersionId: 'version-junho-1' },
      { id: 'deliverable-sora', missionId: 'mission-beauty-1', memberId: 'user-sora', status: 'pending_review', latestVersionId: 'version-sora-1' },
    ],
    versions: [
      {
        id: 'version-junho-1',
        deliverableId: 'deliverable-junho',
        number: 1,
        content: 'https://example.com/share/junho-food-v1',
        description: JUNHO_DESC,
        demoCover: 'galbi',
        changeNote: '',
        submittedAt: at(-3 * DAY),
        late: false,
      },
      {
        id: 'version-sora-1',
        deliverableId: 'deliverable-sora',
        number: 1,
        content: 'https://example.com/share/sora-makeup-v1',
        description: '쿠션·아이브로우·립 세 단계로 나눴어요.',
        changeNote: '',
        submittedAt: at(-2 * DAY),
        late: false,
      },
    ],
    feedbacks: [
      {
        id: 'feedback-junho-1',
        deliverableId: 'deliverable-junho',
        versionId: 'version-junho-1',
        result: 'completed',
        comment: '첫 장면에서 메뉴가 바로 보여서 좋아요. 가게 위치 자막도 기준에 맞아요.',
        authorId: 'user-jihun',
        createdAt: at(-2 * DAY - 4 * HOUR),
      },
    ],
    notifications: [
      {
        id: 'notification-junho-1',
        eventId: 'feedback-junho-1',
        kind: 'feedback',
        recipientId: 'user-junho',
        missionId: 'mission-food-1',
        deliverableId: 'deliverable-junho',
        feedbackId: 'feedback-junho-1',
        createdAt: at(-2 * DAY - 4 * HOUR),
      },
    ],
    // 우수 사례·내 제안을 시연하기 위한 예시 (모두 가상)
    posts: [
      {
        id: 'post-junho-1',
        deliverableId: 'deliverable-junho',
        platform: '유튜브',
        url: 'https://youtube.example/shorts/junho-noodle',
        publishedOn: todayKst(at(-2 * DAY)),
        createdAt: at(-2 * DAY),
        updatedAt: at(-2 * DAY),
      },
    ],
    observations: [
      {
        id: 'observation-junho-0',
        postId: 'post-junho-1',
        checkedOn: todayKst(at(-2 * DAY)),
        views: 380,
        retrospective: '',
        source: 'manual',
        createdAt: at(-2 * DAY + 6 * HOUR),
        updatedAt: at(-2 * DAY + 6 * HOUR),
      },
      {
        id: 'observation-junho-1',
        postId: 'post-junho-1',
        checkedOn: todayKst(at(-1 * DAY)),
        views: 83485,
        retrospective: '첫 장면을 바꾼 뒤 끝까지 본 비율이 늘었어요.',
        source: 'manual',
        createdAt: at(-1 * DAY),
        updatedAt: at(-1 * DAY),
      },
    ],
    proposals: [
      {
        id: 'proposal-junho-1',
        creatorId: 'user-junho',
        proposedOn: todayKst(at(-1 * DAY)),
        owner: '서연',
        kind: 'commerce',
        brand: '동네 분식 밀키트 (가상)',
        content: '비빔국수 밀키트 조리 과정을 숏폼 1편으로 소개하는 커머스 제안이에요.',
        status: 'delivered',
        internalMemo: '단가는 다음 주 협의 예정',
        createdBy: 'user-seoyeon',
        createdAt: at(-1 * DAY),
        history: [
          { from: null, to: 'preparing', by: 'user-seoyeon', at: at(-1 * DAY - 2 * HOUR) },
          { from: 'preparing', to: 'delivered', by: 'user-seoyeon', at: at(-1 * DAY) },
        ],
      },
      {
        id: 'proposal-junho-0',
        creatorId: 'user-junho',
        proposedOn: todayKst(at(-30 * DAY)),
        owner: '서연',
        kind: 'ad',
        brand: '을지로 국숫집 (가상)',
        content: '가게 소개 숏폼 1편 광고 제안이에요.',
        status: 'closed',
        internalMemo: '',
        createdBy: 'user-seoyeon',
        createdAt: at(-30 * DAY),
        history: [
          { from: null, to: 'delivered', by: 'user-seoyeon', at: at(-30 * DAY) },
          { from: 'delivered', to: 'confirmed', by: 'user-seoyeon', at: at(-25 * DAY) },
          { from: 'confirmed', to: 'closed', by: 'user-seoyeon', at: at(-10 * DAY) },
        ],
      },
    ],
    communityPosts: [],
    showcases: [
      {
        id: 'showcase-junho-1',
        deliverableId: 'deliverable-junho',
        comment: '말보다 먼저 음식이 움직이게 해서 넘기지 않고 보게 만들었어요.',
        headline: '첫 3초에 갈비를 들어 올리는 장면으로 시작했어요',
        consent: 'agreed',
        consentAt: at(-1 * DAY + 2 * HOUR),
        authorId: 'user-jihun',
        createdAt: at(-1 * DAY + HOUR),
        // 2026-12-08 사용자 결정: 시연용 가상 이미지(세로 쇼츠 썸네일)를 16:9 틀(양옆 흐림)에 보여 준다
        demoCover: 'galbi',
      },
    ],
    // D: 전체 크루 게시판 예시 (가상 글)
    globalPosts: [
      {
        id: 'global-post-1',
        authorId: 'user-sora',
        title: '조명 없이 밤에 촬영하는 법',
        body: '가게 간판 불빛과 휴대폰 손전등 하나로 충분했어요. 손전등은 천장에 비춰 반사광으로 쓰면 얼굴이 덜 번들거려요.',
        question: false,
        createdAt: at(-1 * DAY - 3 * HOUR),
      },
      {
        id: 'global-post-2',
        authorId: 'user-haneul',
        title: '자막 글꼴 추천해 주세요',
        body: '가게 이름 자막에 쓸 글꼴을 찾고 있어요. 무료로 상업 이용이 되는 글꼴이면 좋겠어요.',
        question: true,
        createdAt: at(-5 * HOUR),
      },
    ],
    globalComments: [
      { id: 'global-comment-1', postId: 'global-post-1', authorId: 'user-junho', body: '반사광 팁 좋네요. 저도 써 볼게요.', createdAt: at(-1 * DAY) },
    ],
    reports: [],
    boardConsents: { 'user-sora': at(-1 * DAY - 3 * HOUR), 'user-haneul': at(-5 * HOUR), 'user-junho': at(-1 * DAY) },
    // 2026-11-23: 8주 프로그램. 지금이 3주차가 되도록 2주 전 월요일을 1주차로
    programs: [
      {
        crewId: 'crew-food',
        title: '2026 겨울 1기',
        startsAt: new Date(new Date(kstWeekStart(now)).getTime() - 14 * DAY).toISOString(),
        weeks: defaultWeeks('푸드').map((w) =>
          w.n === 1
            ? { ...w, goal: '내 채널의 방향을 한 문장으로 정하고 첫 영상 기획안을 써 봐요.', how: '월요일 미션 공개 → 일요일 23:59 마감 → 다음 주 화요일까지 피드백', criteria: ['채널 소개 30초 이내', '기획안 양식 사용'], note: '첫 주라 완성도보다 꾸준히 내는 게 중요해요.' }
            : w.n === 2
              ? { ...w, goal: '처음 3초 안에 시청자를 붙잡는 장면을 만들어요.', how: '월요일 미션 공개 → 일요일 23:59 마감', criteria: ['첫 장면에 결과물 먼저', '자막 한 줄 이내'] }
              : w.n === 3
                ? { ...w, goal: '스마트폰으로 음식이 맛있어 보이는 구도를 찾아요.', how: '월요일 미션 공개 → 일요일 23:59 마감 · 수요일 저녁 온라인 질의응답(선택)', criteria: ['위에서·옆에서·가까이 세 구도 이상', '60초 이내 세로 영상'], note: '가게 촬영 전에 사장님께 허락받는 것 잊지 마세요.' }
                : w,
        ),
      },
      {
        crewId: 'crew-beauty',
        title: '2026 겨울 1기',
        startsAt: new Date(new Date(kstWeekStart(now)).getTime() - 14 * DAY).toISOString(),
        weeks: defaultWeeks('뷰티').map((w) => (w.n === 3 ? { ...w, goal: '바르기 전·후 변화를 한 화면에서 보여줘요.', criteria: ['같은 조명·같은 각도', '전후 비교 컷 2장 이상'] } : w)),
      },
    ],
    // 2026-11-23: 크루 자료실 (시연용: 파일 이름·크기만, 실제 파일은 없음)
    // 2026-12-18 견본 20: 크루 일정 (시연용 예시)
    calendarEvents: demoCalendarEvents(now),
    // 2026-12-08 견본 15: 운영자가 미리 등록한 구글 이메일 (시연용 예시). 다혜는 아직 가입하지 않음
    registrations: [
      ...(
        [
          ['minji.creator', 'crew-food', 'member'],
          ['junho.food', 'crew-food', 'member'],
          ['haneul.eats', 'crew-food', 'member'],
          ['jihun.leader', 'crew-food', 'leader'],
          ['sora.beauty', 'crew-beauty', 'member'],
          ['yuna.makeup', 'crew-beauty', 'member'],
          ['yujin.leader', 'crew-beauty', 'leader'],
        ] as const
      ).map(([e, crewId, role], i) => ({ id: `reg-${i + 1}`, email: `${e}@gmail.com`, crewId, role, createdAt: at(-20 * DAY), createdBy: 'user-seoyeon' })),
    ],
    materials: [
      { id: 'material-1', crewId: 'crew-food', title: '3주차 촬영 구도 정리', description: '수업에서 본 구도 7가지를 정리했어요. 2쪽 예시 사진을 꼭 보세요.', files: [{ name: '3주차_촬영구도_정리.pdf', size: 2_516_582, ext: 'pdf' }, { name: '예시사진_모음.zip', size: 18_874_368, ext: 'zip' }], week: 3, authorId: 'user-jihun', createdAt: at(-2 * DAY) },
      {
        id: 'material-2', crewId: 'crew-food', title: '기획안 양식', description: '모든 미션 기획안은 이 양식으로 써 주세요.', files: [{ name: '기획안_양식_v2.docx', size: 38_912, ext: 'docx' }], week: null, authorId: 'user-jihun', createdAt: at(-9 * DAY),
        previous: [{ files: [{ name: '기획안_양식.docx', size: 36_100, ext: 'docx' }], authorId: 'user-jihun', createdAt: at(-16 * DAY) }],
      },
      { id: 'material-3', crewId: 'crew-food', title: '조회수 10만 떡볶이 숏폼 분석', url: 'https://example.com/case/tteokbokki', week: 2, authorId: 'user-jihun', createdAt: at(-10 * DAY) },
      { id: 'material-4', crewId: 'crew-beauty', title: '전후 비교 촬영 가이드', files: [{ name: '전후비교_가이드.pdf', size: 1_887_436, ext: 'pdf' }], week: 3, authorId: 'user-yujin', createdAt: at(-2 * DAY) },
    ],
    // 6-C: 관리자 공지 예시 (모든 담당 크루)
    adminNotices: [
      {
        id: 'admin-notice-1',
        authorId: 'user-seoyeon',
        title: '11월 광고 제안 응답 안내',
        body: '광고 제안은 받은 뒤 2일 안에 수락이나 거절로 답해 주세요. 응답이 없으면 운영팀이 다시 알려 드려요.',
        crewIds: ['crew-food', 'crew-beauty'],
        createdAt: at(-2 * DAY),
      },
    ],
    readMarks: {},
    // 5단계 수익 기록 예시 (가상, 정산 아님)
    revenues: [
      {
        id: 'revenue-junho-0',
        proposalId: 'proposal-junho-0',
        amount: 300000,
        payStatus: 'paid',
        basisOn: todayKst(at(-10 * DAY)),
        updatedBy: 'user-seoyeon',
        updatedAt: at(-10 * DAY),
      },
    ],
    recordRequests: [],
    nudges: [],
    // 6-B 광고 제안 예시 (가상): 크루원 2명에게 보낸 제안(응답 대기, 3일 전), 크루장에게 보낸 공동구매 제안(1일 전)
    offers: [
      {
        id: 'offer-1',
        brand: '동네 분식 (가상)',
        product: '비빔국수 밀키트',
        category: '푸드',
        description: '3분 조리 비빔국수 밀키트예요. 조리 과정을 숏폼 1편으로 소개해 주세요.',
        format: 'commerce',
        price: 300000,
        uploadOn: todayKst(at(8 * DAY)),
        note: '업로드 이틀 전까지 촬영 가능하면 좋아요',
        recipientType: 'member',
        createdBy: 'user-seoyeon',
        createdAt: at(-3 * DAY),
      },
      {
        id: 'offer-2',
        brand: '로컬 소스 (가상)',
        product: '고추장 소스 3종',
        category: '푸드',
        description: '소스 3종 공동구매예요. 크루에서 진행할 크루원을 정해 주세요.',
        format: 'group_buy',
        price: 200000,
        uploadOn: todayKst(at(13 * DAY)),
        note: '판매 수수료는 별도 안내',
        recipientType: 'leader',
        createdBy: 'user-seoyeon',
        createdAt: at(-1 * DAY),
      },
    ],
    offerRecipients: [
      { id: 'offer-1-minji', offerId: 'offer-1', userId: 'user-minji', response: 'pending', reminders: [] },
      { id: 'offer-1-haneul', offerId: 'offer-1', userId: 'user-haneul', response: 'pending', reminders: [] },
      { id: 'offer-2-jihun', offerId: 'offer-2', userId: 'user-jihun', response: 'pending', reminders: [] },
    ],
    offerForwards: [],
    offerRecommendations: [],
    comments: [],
  };
}

/** 시연용 크루 일정: 기준 시각의 한국 날짜에서 며칠 뒤 (푸드 A 크루) */
function demoCalendarEvents(now: Instant): CalendarEvent[] {
  const dayAfter = (n: number) => todayKst(new Date(new Date(now).getTime() + n * DAY).toISOString());
  const base = { crewId: 'crew-food', createdAt: now, demo: true } as const;
  return [
    { ...base, id: 'calendar-demo-meet', title: '크루 정기 모임 (예시)', day: dayAfter(1), time: '19:00', visibility: 'crew', authorId: 'user-jihun' },
    { ...base, id: 'calendar-demo-ops', title: '광고주 미팅 (예시)', day: dayAfter(4), time: '14:00', visibility: 'admin', authorId: 'user-seoyeon' },
    { ...base, id: 'calendar-demo-me', title: '정산 서류 정리 (예시)', day: dayAfter(6), visibility: 'private', authorId: 'user-jihun' },
  ];
}

// 2026-12-08 사용자 결정: 준호 우수 사례 예시를 갈비찜 영상으로 바꿈
const JUNHO_DESC = '동네 갈비찜집. 첫 장면에 집게로 갈비를 들어 올리는 모습을 바로 보여줬어요.';
const JUNHO_LINK = 'https://example.com/share/junho-food-v1';
const JUNHO_OLD_DESC = '을지로 국숫집. 첫 장면에 비빔국수를 바로 보여줬어요.';
const JUNHO_SHOWCASE = {
  headline: '첫 3초에 갈비를 들어 올리는 장면으로 시작했어요',
  comment: '말보다 먼저 음식이 움직이게 해서 넘기지 않고 보게 만들었어요.',
  demoCover: 'galbi' as const,
};

/**
 * 이미 브라우저에 저장된 시연 데이터의 예시 기록을 지금 예시 내용으로 맞춘다.
 * 예시 데이터는 처음 열 때만 만들어 저장하므로, 예시 문구를 바꿔도 예전에 연 브라우저에는 반영되지 않는다.
 * 예시 id 의 기록이 예전 예시 그대로일 때만 바꾸고, 사용자가 만든 기록은 건드리지 않는다. 바뀐 것이 없으면 같은 객체를 돌려준다.
 */
const DEMO_CHANNEL: Record<string, string> = {
  'user-minji': '유튜브 · 민지의 동네한끼 (예시)',
  'user-junho': '인스타그램 · 준호네 맛집지도 (예시)',
  'user-haneul': '틱톡 · 하늘먹방 (예시)',
  'user-jihun': '유튜브 · 지훈의 맛집탐방 (예시)',
  'user-sora': '유튜브 · 소라뷰티 (예시)',
  'user-yuna': '인스타그램 · 유나메이크업 (예시)',
};

export function refreshDemoExamples(d: AppData, now: Instant = d.seededAt): AppData {
  let next = d;
  // 2026-12-18 견본 20: 크루 일정 칸이 없던 예전 데이터에는 예시 일정을 넣는다 (칸이 있으면 비어 있어도 그대로)
  if (!d.calendarEvents) next = { ...next, calendarEvents: demoCalendarEvents(now) };
  // 견본 21: 예시 출석·채널
  // 견본 21: 출석 칸이 없던 예전 데이터에만 예시 출석·채널을 넣는다 (이후 사용자가 지운 채널은 다시 넣지 않는다)
  if (!d.attendance) next = { ...next, attendance: demoAttendance(next, now), users: next.users.map((u) => (DEMO_CHANNEL[u.id] && !u.channel ? { ...u, channel: DEMO_CHANNEL[u.id] } : u)) };
  const sc = d.showcases.find((x) => x.id === 'showcase-junho-1');
  if (sc && sc.demoCover !== 'galbi') {
    next = { ...next, showcases: next.showcases.map((x) => (x.id === sc.id ? { ...x, ...JUNHO_SHOWCASE } : x)) };
  }
  if (d.versions.some((v) => v.id === 'version-junho-1' && v.description === JUNHO_OLD_DESC)) {
    next = { ...next, versions: next.versions.map((v) => (v.id === 'version-junho-1' ? { ...v, description: JUNHO_DESC } : v)) };
  }
  // 준호 제출 표지도 같은 가상 이미지로 (제출 링크가 예시 주소 그대로일 때만)
  if (next.versions.some((v) => v.id === 'version-junho-1' && v.content === JUNHO_LINK && v.demoCover !== 'galbi')) {
    next = { ...next, versions: next.versions.map((v) => (v.id === 'version-junho-1' ? { ...v, demoCover: 'galbi' as const } : v)) };
  }
  return next;
}
