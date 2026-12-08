import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { FeedbackComposer, ReviewResultBox } from '../../components/FeedbackComposer/FeedbackComposer';
import { FilterTabs } from '../../components/FilterTabs/FilterTabs';
import { ListRow, RowList } from '../../components/ListRow/ListRow';
import { BackToList, PanelHead, SplitView } from '../../components/SplitView/SplitView';
import { StatusChip } from '../../components/StatusChip/StatusChip';
import { SubmissionCover } from '../../components/SubmissionCover/SubmissionCover';
import { crewProfile } from '../../domain/crewProfile';
import { parseYouTube } from '../../domain/linkCover';
import { Tag } from '../../components/Tag/Tag';
import { VersionTimeline } from '../../components/VersionTimeline/VersionTimeline';
import { aggregateStatuses } from '../../domain/aggregate';
import { getCrew, getFeedback, nextPending, reviewEntries, type ReviewEntry } from '../../domain/queries';
import { STATUS_LABEL, SUBMISSION_STATUSES, type SubmissionStatus } from '../../domain/status';
import { formatList } from '../../domain/time';
import type { Feedback, Mission } from '../../domain/types';
import { useStore } from '../../state/AppStore';
import type { Route } from '../../state/routes';
import { pageStyles as ps } from '../common/Page';
import { useDetailScroll } from '../common/useDetailScroll';

const EMPTY_FILTER: Record<SubmissionStatus, string> = {
  pending_review: '검토 대기인 제출물이 없어요',
  revision_requested: '피드백 상태인 제출물이 없어요',
  completed: '완료인 제출물이 없어요',
  not_submitted: '미제출인 대상자가 없어요',
};

interface Processed {
  /** 처리한 순간의 화면. 화면 조건이 바뀌면 읽기 전용 결과를 내린다 */
  route: Route;
  memberId: string;
  feedback: Feedback;
}

type ReviewRoute = Extract<Route, { screen: 'review' }>;

/**
 * 퀵 리뷰 작업 영역 (F-04·F-05). P-05 퀵 리뷰 페이지가 쓴다.
 * 상태 필터 → 대상자 목록 | 선택 제출물 상세. 처리 직후 읽기 전용 결과, 다음 검토 대기,
 * 빈 필터의 빈 상세 규칙은 그대로다. 미션이 바뀌면 부모가 key 로 다시 만든다.
 */
export function ReviewWorkspace({ mission, route }: { mission: Mission; route: ReviewRoute }) {
  const { data, navigate, route: currentRoute } = useStore();
  const filter = route.filter ?? 'pending_review';
  const [processed, setProcessed] = useState<Processed | null>(null);
  const [leaving, setLeaving] = useState<{ entry: ReviewEntry; index: number } | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const { detailRef, listRef, toDetail, toList } = useDetailScroll();

  const activeProcessed = processed && processed.route === currentRoute ? processed : null;
  const all = reviewEntries(data, mission);
  const filtered = all.filter((e) => e.status === filter);
  const listed = [...filtered];
  if (leaving && activeProcessed && !listed.some((e) => e.member.id === leaving.entry.member.id)) {
    listed.splice(Math.min(leaving.index, listed.length), 0, leaving.entry);
  }

  const selectedId = activeProcessed?.memberId ?? route.memberId ?? filtered[0]?.member.id;
  const selected =
    all.find((e) => e.member.id === selectedId && (e.status === filter || e.member.id === activeProcessed?.memberId)) ??
    undefined;

  const counts = aggregateStatuses(data, { missionIds: [mission.id] });

  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setLeaving(null), 220);
    return () => clearTimeout(t);
  }, [leaving]);

  useEffect(() => {
    if (activeProcessed) resultRef.current?.focus();
  }, [activeProcessed]);

  const go = (patch: Partial<ReviewRoute>) => navigate({ screen: 'review', missionId: mission.id, filter, ...patch });

  function onSaved(entry: ReviewEntry, feedback: Feedback) {
    const index = filtered.findIndex((e) => e.member.id === entry.member.id);
    setLeaving({ entry, index: Math.max(index, 0) });
    setProcessed({ route: currentRoute, memberId: entry.member.id, feedback });
  }

  const next = nextPending(data, mission, activeProcessed?.memberId);
  const crew = getCrew(data, mission.crewId);
  const category = crew ? crewProfile(crew).category : null;

  const list = (
    <div ref={listRef}>
      <PanelHead
        title={filter === 'pending_review' ? '먼저 제출한 순서' : '이름순'}
        aside={
          <span className="num">
            {filtered.length}명
          </span>
        }
      />
      {listed.length === 0 ? (
        <EmptyState title={EMPTY_FILTER[filter]}>다른 상태를 고르거나 다른 미션을 선택하세요.</EmptyState>
      ) : (
        <RowList label={`${STATUS_LABEL[filter]} 목록`}>
          {listed.map((e) => (
            <ListRow
              key={e.member.id}
              leaving={leaving?.entry.member.id === e.member.id && e.status !== filter}
              selected={selected?.member.id === e.member.id}
              onSelect={async () => {
                if (await go({ memberId: e.member.id })) toDetail();
              }}
              media={mission.format === 'link' && e.latest ? <SubmissionCover content={e.latest.content} format="link" category={category} size="mini" demo={e.latest.demoCover} /> : undefined}
              leading={<span className="status-glyph" data-status={e.status} aria-hidden="true" />}
              title={e.member.name}
              trailing={
                e.latest && (
                  <time dateTime={e.latest.submittedAt}>{formatList(e.latest.submittedAt)}</time>
                )
              }
              meta={
                <>
                  <span className="sr-only">{STATUS_LABEL[e.status]},</span>
                  {e.latest ? `${e.latest.number}차 제출${e.latest.edits?.length ? ' (수정됨)' : ''}${e.latest.files?.length ? ` · 파일 ${e.latest.files.length}개` : ''}` : '제출 없음'}
                  {e.latest?.late && <Tag>기한 후 제출</Tag>}
                </>
              }
            />
          ))}
        </RowList>
      )}
    </div>
  );

  let detail;
  if (!selected) {
    detail = filtered.length === 0 ? (
      <EmptyState title={EMPTY_FILTER[filter]}>다른 상태를 고르거나 다른 미션을 선택하세요.</EmptyState>
    ) : (
      <EmptyState title="제출자를 고르세요">왼쪽 목록에서 검토할 사람을 고르세요.</EmptyState>
    );
  } else {
    const { member, deliverable, latest } = selected;
    const showComposer =
      !activeProcessed && deliverable?.status === 'pending_review' && latest && latest.id === deliverable.latestVersionId;
    detail = (
      <div className={ps.detail}>
        <BackToList onClick={toList} />
        <div className={ps.who}>
          <div>
            <h2 className={ps.whoName}>{member.name}</h2>
            <p className={ps.muted}>{latest ? `결과물 1건, 제출 ${latest.number}회` : '아직 제출 없음'}</p>
          </div>
          <StatusChip status={selected.status} />
        </div>
        {/* 제출물 커버 (1단계): 최신 제출을 크게. 누르면 원래 링크를 새 창으로 */}
        {mission.format === 'link' && latest && (
          <SubmissionCover content={latest.content} format="link" category={category} size="big" version={latest.number} demo={latest.demoCover} label={`${member.name} ${latest.number}차 제출 ${parseYouTube(latest.content) ? '영상 유튜브에서' : '링크'} 열기`} />
        )}
        {deliverable ? (
          <VersionTimeline data={data} deliverable={deliverable} format={mission.format} category={category} showEditHistory />
        ) : (
          <EmptyState title="아직 제출한 결과물이 없어요">제출하면 여기에서 검토할 수 있어요.</EmptyState>
        )}
        {showComposer && deliverable && latest && (
          <FeedbackComposer
            key={latest.id}
            deliverableId={deliverable.id}
            version={latest}
            memberName={member.name}
            onSaved={(fb) => onSaved(selected, fb)}
          />
        )}
        {activeProcessed && activeProcessed.memberId === member.id && (
          <div className={ps.section} ref={resultRef} tabIndex={-1} aria-label="방금 처리한 결과">
            <ReviewResultBox feedback={getFeedback(data, activeProcessed.feedback.id) ?? activeProcessed.feedback} />
            <div className={ps.actions}>
              {next ? (
                <Button
                  variant="action"
                  onClick={async () => {
                    if (await go({ filter: 'pending_review', memberId: next.member.id })) toDetail();
                  }}
                >
                  다음 검토 대기: {next.member.name}
                </Button>
              ) : (
                <Button disabled>남은 검토 대기 없음</Button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={ps.group}>
      <FilterTabs
        label="제출 상태"
        idPrefix="review"
        panelId="review-panel"
        selected={filter}
        onSelect={(k) => void go({ filter: k, memberId: undefined })}
        items={SUBMISSION_STATUSES.map((s) => ({
          key: s,
          label: STATUS_LABEL[s],
          count: counts.counts[s],
          glyph: <span className="status-glyph" data-status={s} aria-hidden="true" />,
        }))}
      />
      <div role="tabpanel" id="review-panel" aria-labelledby={`review-tab-${filter}`}>
        <SplitView ref={detailRef} list={list} detail={detail} listLabel="제출자 목록" detailLabel="선택한 제출물" />
      </div>
    </div>
  );
}
