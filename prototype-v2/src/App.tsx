import { LibraryPage } from './features/library/LibraryPage';
import { useEffect, useState } from 'react';
import { BoardScreen } from './features/board/BoardScreen';
import { BoardPolicyPage } from './features/board/BoardPolicyPage';
import { BackButton } from './components/BackButton/BackButton';
import { Button } from './components/Button/Button';
import { ConfirmDialog } from './components/ConfirmDialog/ConfirmDialog';
import { ErrorBand } from './components/Field/Field';
import { SaveNotice } from './components/SaveNotice/SaveNotice';
import { TopNav } from './components/TopNav/TopNav';
import { createSeed, refreshDemoExamples } from './data/seed';
import { Denied, LoginRequired } from './features/common/Page';
import { LoginPage } from './features/public/LoginPage';
import { GuidePage } from './features/public/GuidePage';
import { SiteFooter } from './components/SiteFooter/SiteFooter';
import { isPublic } from './state/routes';
import { HomePage } from './features/home/HomePage';
import { CrewHomePage } from './features/crew/CrewHomePage';
import { ReviewPage } from './features/review/ReviewPage';
import { CrewNav, crewSpaceOf } from './components/CrewNav/CrewNav';
import { MissionListPage } from './features/missions/MissionListPage';
import { LeaderMissionPage } from './features/missions/LeaderMissionPage';
import { MissionCreatePage } from './features/missions/MissionCreatePage';
import { MissionEditPage } from './features/missions/MissionEditPage';
import { CommunityScreen } from './features/community/CommunityScreen';
import { MemberMissionPage } from './features/my-missions/MemberMissionPage';
import { RecordPage } from './features/my-missions/RecordPage';
import { InboxPage } from './features/inbox/InboxPage';
import { MyProposalsPage } from './features/my-proposals/MyProposalsPage';
import { ShowcasesPage } from './features/showcase/ShowcasesPage';
import { MyPerformancePage } from './features/performance/MyPerformancePage';
import { CrewPerformancePage } from './features/performance/CrewPerformancePage';
import { NotificationsScreen } from './features/notifications/NotificationsScreen';
import { OverviewScreen } from './features/overview/OverviewScreen';
import type { AppData } from './domain/types';
import { StoreProvider, useStore } from './state/AppStore';
import type { Storage } from './storage/storage';
import styles from './App.module.css';

type Boot =
  | { kind: 'ready'; data: AppData; warning: string | null }
  | { kind: 'incompatible' }
  | { kind: 'unreadable' };

function boot(storage: Storage, volatileWarning: string | null): Boot {
  const loaded = storage.load();
  if (loaded.kind === 'ok') {
    // 예전에 저장된 시연 데이터의 예시 기록을 지금 예시 내용으로 맞춘다 (바뀐 게 있을 때만 저장)
    const data = refreshDemoExamples(loaded.data, new Date().toISOString());
    if (data !== loaded.data) {
      try {
        storage.save(data);
      } catch {
        // 저장하지 못해도 화면에는 맞춘 내용을 보여 준다
      }
    }
    return { kind: 'ready', data, warning: volatileWarning };
  }
  if (loaded.kind === 'incompatible') return { kind: 'incompatible' };
  if (loaded.kind === 'unreadable') return { kind: 'unreadable' };
  // 최초 실행: 이때만 예시 날짜를 만든다
  const seed = createSeed(new Date().toISOString());
  try {
    storage.save(seed);
    return { kind: 'ready', data: seed, warning: volatileWarning };
  } catch {
    return {
      kind: 'ready',
      data: seed,
      warning: '브라우저에 저장하지 못했어요. 새로고침하면 기록이 사라질 수 있어요. 시크릿 모드나 저장 공간을 확인해 주세요.',
    };
  }
}

export function App({ storage, volatileWarning = null }: { storage: Storage; volatileWarning?: string | null }) {
  const [state, setState] = useState<Boot>(() => boot(storage, volatileWarning));
  if (state.kind !== 'ready') {
    return <LoadIssue storage={storage} kind={state.kind} onReset={(data) => setState({ kind: 'ready', data, warning: null })} />;
  }
  return (
    <StoreProvider storage={storage} initialData={state.data} initialStorageWarning={state.warning}>
      <Shell />
    </StoreProvider>
  );
}

function Shell() {
  const { data, session, user, route, routeAllowed, dialog, toast, storageWarning } = useStore();
  // 다른 페이지로 바뀌면 맨 위에서 시작한다 (같은 페이지 안의 선택 변경은 그대로)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.screen]);
  const crewSpace = session && routeAllowed ? crewSpaceOf(data, user, route) : null;
  let screen;
  // 보호 페이지는 로그인했을 때만 그린다. 비로그인이면 내용 없이 로그인 안내만 (N-03)
  if (!session && !isPublic(route)) screen = <LoginRequired />;
  else if (!routeAllowed) screen = <Denied />;
  else {
    switch (route.screen) {
      case 'home':
        screen = <HomePage />;
        break;
      case 'login':
        screen = <LoginPage key={route.reason ?? 'login'} route={route} />;
        break;
      case 'guide':
        screen = <GuidePage />;
        break;
      case 'showcases':
        screen = <ShowcasesPage focusId={route.showcaseId} />;
        break;
      case 'inbox':
        screen = <InboxPage key={user.id} />;
        break;
      case 'my-proposals':
        screen = <MyProposalsPage />;
        break;
      case 'my-performance':
        screen = <MyPerformancePage />;
        break;
      case 'crew-performance':
        screen = <CrewPerformancePage key={`${route.crewId}-${route.memberId ?? ''}`} route={route} />;
        break;
      case 'crew':
        screen = <CrewHomePage crewId={route.crewId} />;
        break;
      case 'missions':
        screen = <MissionListPage crewId={route.crewId} />;
        break;
      case 'library':
        screen = <LibraryPage key={`library-${route.crewId}-${route.materialId ?? ''}`} crewId={route.crewId} week={route.week} writing={route.writing} materialId={route.materialId} editing={route.editing} />;
        break;
      case 'mission':
        // 같은 미션 ID 를 역할에 맞게: 크루원은 단일 본문, 크루장은 기준·현황 + 퀵 리뷰 열기
        screen =
          user.role === 'leader' ? (
            route.editing ? (
              <MissionEditPage key={`edit-${route.missionId}`} missionId={route.missionId} />
            ) : (
              <LeaderMissionPage key={route.missionId} missionId={route.missionId} />
            )
          ) : (
            <MemberMissionPage missionId={route.missionId} feedbackId={route.feedbackId} />
          );
        break;
      case 'mission-create':
        screen = <MissionCreatePage crewId={route.crewId} />;
        break;
      case 'review':
        screen = <ReviewPage route={route} />;
        break;
      case 'record':
        screen = <RecordPage key={route.missionId} missionId={route.missionId} />;
        break;
      case 'notifications':
        screen = <NotificationsScreen />;
        break;
      case 'overview':
        screen = <OverviewScreen />;
        break;
      case 'community':
        screen = <CommunityScreen key={route.crewId} crewId={route.crewId} />;
        break;
      case 'qna':
        screen = <CommunityScreen key={`qna-${route.crewId}`} crewId={route.crewId} board="qna" />;
        break;
      case 'board':
        screen = <BoardScreen />;
        break;
      case 'board-policy':
        screen = <BoardPolicyPage />;
        break;
      case 'notice':
        screen = <CommunityScreen key={`notice-${route.crewId}`} crewId={route.crewId} board="notice" />;
        break;
    }
  }
  return (
    <div className={styles.app} data-landing={(!session && route.screen === 'home') || undefined}>
      <TopNav />
      {/* 04 4장: 퀵 리뷰·운영은 비교 작업에 맞게 넓게 (1440px), 나머지는 1200px */}
      {/* v0.7: 크루 공간 화면은 왼쪽 크루 메뉴 카드 + 내용. 퀵 리뷰·운영은 넓게 (1440px), 나머지는 1200px */}
      <main
        className={styles.main}
        id="main"
        data-screen={route.screen}
        data-wide={route.screen === 'review' || route.screen === 'overview' || route.screen === 'crew-performance' || route.screen === 'my-performance' || undefined}
      >
        {storageWarning && <ErrorBand>{storageWarning}</ErrorBand>}
        {crewSpace ? (
          <div className={styles.crewGrid}>
            <CrewNav crew={crewSpace} />
            <div className={styles.crewContent}>
              <BackButton />
              {screen}
            </div>
          </div>
        ) : (
          <>
            <BackButton />
            {screen}
          </>
        )}
      </main>
      <SiteFooter />
      <SaveNotice key={toast?.id} message={toast?.message ?? null} />
      {dialog && (
        <ConfirmDialog
          title={dialog.title}
          body={dialog.body}
          stayLabel={dialog.stayLabel}
          goLabel={dialog.goLabel}
          detail={dialog.detail}
          requireCheck={dialog.requireCheck}
          onResolve={dialog.resolve}
        />
      )}
    </div>
  );
}

/** 저장 형식 버전 불일치·읽을 수 없는 저장값. 자동 삭제하지 않고 초기화를 안내한다. */
function LoadIssue({
  storage,
  kind,
  onReset,
}: {
  storage: Storage;
  kind: 'incompatible' | 'unreadable';
  onReset: (data: AppData) => void;
}) {
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className={styles.issue}>
      <ErrorBand>
        {kind === 'incompatible'
          ? '저장된 예시 데이터가 이 버전과 맞지 않아요. 예시 데이터를 초기화하면 다시 쓸 수 있어요.'
          : '저장된 예시 데이터를 읽을 수 없어요. 예시 데이터를 초기화하면 다시 쓸 수 있어요.'}
      </ErrorBand>
      {failed && <ErrorBand>예시 데이터를 초기화하지 못했어요. 브라우저 저장 공간을 확인한 뒤 다시 시도해 주세요.</ErrorBand>}
      <div>
        <Button variant="strong" onClick={() => setAsking(true)}>
          예시 데이터 초기화
        </Button>
      </div>
      {asking && (
        <ConfirmDialog
          title="예시 데이터를 처음 상태로 되돌릴까요?"
          body="이 앱의 저장값만 처음 예시로 바뀌어요. 다른 사이트의 저장값은 그대로예요."
          stayLabel="계속 사용"
          goLabel="초기화하기"
          onResolve={(go) => {
            setAsking(false);
            if (!go) return;
            const seed = createSeed(new Date().toISOString());
            try {
              storage.save(seed);
              onReset(seed);
            } catch {
              setFailed(true);
            }
          }}
        />
      )}
    </div>
  );
}
