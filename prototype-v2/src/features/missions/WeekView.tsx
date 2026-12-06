import { useState } from 'react';
import { Button } from '../../components/Button/Button';
import { DueBadge } from '../../components/DueBadge/DueBadge';
import { StatusChip } from '../../components/StatusChip/StatusChip';
import { Tag } from '../../components/Tag/Tag';
import { WeekDetail } from '../../components/WeekDetail/WeekDetail';
import { dueState } from '../../domain/due';
import { missionStarted } from '../../domain/missionEdit';
import { currentWeek, leaderWeekSummary, memberWeek, missionWeek, programOf, PROGRAM_WEEKS, taskAction, weekInfo, weekMark, weekRange } from '../../domain/program';
import { deliverableOf, getUser, statusOf } from '../../domain/queries';
import { STATUS_LABEL } from '../../domain/status';
import { formatDateOnly, formatDueColumn, formatList } from '../../domain/time';
import type { Mission } from '../../domain/types';
import { FORMAT_LABEL } from '../../domain/views';
import { useStore } from '../../state/AppStore';
import rs from '../crew/CrewHome.module.css';
import styles from './WeekView.module.css';

/**
 * 미션 페이지 주차별 보기 (사용자 확정 견본 2026-11-23). 크루방과 같은 8주 가로 띠.
 *   크루원: 고른 주차의 미션 + 주차 내용 펼쳐보기. 시작 전 미션은 ‘○일에 열려요’만.
 *   크루장: 띠 칸마다 요약, 고른 주차의 미션(시작 전이면 ‘미션 수정’, 시작 뒤면 🔒 + 마감 연장) + 크루원별 진행 표 + 주차 내용(내용 수정).
 */
export function WeekView({ crewId }: { crewId: string }) {
  const { data, user, navigate } = useStore();
  const [now] = useState(() => new Date().toISOString());
  const program = programOf(data, crewId);
  const cur = program ? currentWeek(program, now) : 1;
  const [sel, setSel] = useState(cur);
  if (!program) return null;
  const leader = user.role === 'leader';
  const info = weekInfo(program, sel);
  const range = weekRange(program, sel);
  const when = sel === cur ? '이번 주' : sel < cur ? '지난 주' : '예정';

  return (
    <div className={rs.weekBox}>
      <ol className={rs.weekStrip} aria-label={`${program.title} 8주 · 주차 고르기`}>
        {Array.from({ length: PROGRAM_WEEKS }, (_, k) => k + 1).map((n) => {
          const mark = leader ? 'none' : weekMark(data, user, program, n, now);
          const sum = leader ? leaderWeekSummary(data, program, n, now) : null;
          return (
            <li key={n}>
              <button
                type="button"
                className={rs.weekBtn}
                aria-pressed={n === sel}
                data-now={n === cur || undefined}
                data-mark={mark === 'none' ? undefined : mark}
                onClick={() => setSel(n)}
                aria-label={`${n}주차 ${weekInfo(program, n).topic}${n === cur ? ', 이번 주' : ''}${sum ? `, ${sum}` : mark === 'done' ? ', 모두 완료' : mark === 'left' ? ', 남은 일 있음' : ''}`}
              >
                <b>
                  {n}주{mark === 'done' && <span className={rs.markDone}> ✓</span>}
                  {mark === 'left' && <span className={rs.markLeft}> !</span>}
                </b>
                <span>{weekInfo(program, n).topic}</span>
                {sum && <small className={styles.sum}>{sum}</small>}
              </button>
            </li>
          );
        })}
      </ol>
      <div className={rs.weekHead}>
        <h3>
          {sel}주차 · {info.topic}
        </h3>
        <span>
          {formatDateOnly(range.start, now)} ~ {formatDateOnly(range.end, now)} · {when}
        </span>
      </div>
      {leader ? <LeaderWeek crewId={crewId} n={sel} now={now} /> : <MemberWeek crewId={crewId} n={sel} cur={cur} now={now} />}
      <WeekDetail key={sel} crewId={crewId} n={sel} editable={leader} />
    </div>
  );

  function MemberWeek({ n, now }: { crewId: string; n: number; cur: number; now: string }) {
    const items = memberWeek(data, user, program!, n, now);
    const firstTodo = items.findIndex((i) => i.status === 'not_submitted' || i.status === 'revision_requested');
    const waiting = data.missions.filter((m) => m.crewId === crewId && m.targetIds.includes(user.id) && m.startsAt && m.startsAt > now && missionWeek(program!, m) === n);
    return (
      <>
        {items.length === 0 && waiting.length === 0 && (
          <p className={rs.weekEmpty}>{n > cur ? '아직 열리지 않은 주차예요. 미션이 열리면 여기에 보여요.' : '이 주차에는 미션이 없어요.'}</p>
        )}
        {items.length > 0 && (
          <ol className={rs.weekTasks} aria-label={`${n}주차 미션`}>
            {items.map(({ mission, status, carried }, i) => {
              const d = formatDueColumn(mission.dueAt);
              const label = taskAction(status);
              return (
                <li key={mission.id} className={rs.task} data-next={i === firstTodo || undefined}>
                  <p className={rs.taskDate}>
                    <b className="num">{d.date}</b>
                    <span>{carried ? `${missionWeek(program!, mission)}주차` : d.rest}</span>
                  </p>
                  <div className={rs.taskBody}>
                    <h3>
                      {carried && <span className={rs.carried}>지난 주차</span>} {mission.title}
                    </h3>
                    <p className={rs.taskMeta}>
                      <StatusChip status={status} />
                      <DueBadge state={dueState(mission, status, now)} />
                      <span>{FORMAT_LABEL[mission.format]} 제출</span>
                    </p>
                  </div>
                  <Button variant={i === firstTodo ? 'action' : 'secondary'} onClick={() => void navigate({ screen: 'mission', missionId: mission.id })} aria-label={`${mission.title} ${label}`}>
                    {label}
                  </Button>
                </li>
              );
            })}
          </ol>
        )}
        {waiting.length > 0 && (
          <p className={rs.weekEmpty}>
            미션 {waiting.length}개가 {formatList(waiting.map((m) => m.startsAt!).sort()[0], now)}에 열려요.
          </p>
        )}
      </>
    );
  }
}

function LeaderWeek({ crewId, n, now }: { crewId: string; n: number; now: string }) {
  const { data } = useStore();
  const program = programOf(data, crewId)!;
  const missions = data.missions.filter((m) => m.crewId === crewId && missionWeek(program, m) === n).sort((a, b) => a.dueAt.localeCompare(b.dueAt) || a.id.localeCompare(b.id));
  if (missions.length === 0) return <p className={rs.weekEmpty}>이 주차에 연 미션이 없어요. 위 ‘미션 등록’에서 마감을 이 주차로 고르면 여기에 보여요.</p>;
  return (
    <div className={styles.leaderList}>
      {missions.map((m) => (
        <LeaderMissionBlock key={m.id} mission={m} now={now} />
      ))}
    </div>
  );
}

function LeaderMissionBlock({ mission, now }: { mission: Mission; now: string }) {
  const { data, navigate } = useStore();
  const started = missionStarted(mission, now);
  const opened = !mission.startsAt || mission.startsAt <= now;
  const submitted = mission.targetIds.filter((id) => deliverableOf(data, mission.id, id)).length;
  const counts: Record<string, number> = {};
  for (const id of mission.targetIds) {
    const s = statusOf(data, mission.id, id);
    counts[s] = (counts[s] ?? 0) + 1;
  }
  return (
    <section className={styles.block} aria-label={mission.title}>
      <div className={styles.mrow}>
        <div className={styles.mbody}>
          <h4>
            <button type="button" className={styles.titleLink} onClick={() => void navigate({ screen: 'mission', missionId: mission.id })}>
              {mission.title}
            </button>
          </h4>
          <p className={styles.meta}>
            {mission.startsAt ? `시작 ${formatList(mission.startsAt, now)} · ` : ''}마감 {formatList(mission.dueAt, now)} · {opened ? `제출 ${submitted}/${mission.targetIds.length}` : `대상 ${mission.targetIds.length}명`}
          </p>
          {mission.startsAt &&
            (started ? (
              <p className={styles.lock}>🔒 이미 시작된 미션이라 내용을 고칠 수 없어요 (마감 연장만 가능)</p>
            ) : (
              <p className={styles.okedit}>✎ 시작 전이라 고칠 수 있어요 · {formatList(mission.startsAt, now)} 전까지</p>
            ))}
        </div>
        <div className={styles.acts}>
          {opened && (
            <Button size="sm" onClick={() => void navigate({ screen: 'review', missionId: mission.id })}>
              퀵 리뷰
            </Button>
          )}
          <Button size="sm" variant={started ? 'quiet' : 'secondary'} onClick={() => void navigate({ screen: 'mission', missionId: mission.id, editing: true })}>
            {started ? '마감 연장' : '미션 수정'}
          </Button>
        </div>
      </div>
      {opened ? (
        <div className={styles.stbox}>
          <p className={styles.stsum}>
            <b>크루원별 진행</b>
            <span>
              {(['completed', 'pending_review', 'revision_requested', 'not_submitted'] as const).map((s) => `${STATUS_LABEL[s]} ${counts[s] ?? 0}`).join(' · ')}
            </span>
          </p>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">크루원</th>
                  <th scope="col">상태</th>
                  <th scope="col">제출</th>
                  <th scope="col">파일</th>
                  <th scope="col">
                    <span className="sr-only">바로가기</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {mission.targetIds.map((id) => {
                  const st = statusOf(data, mission.id, id);
                  const d = deliverableOf(data, mission.id, id);
                  const v = d && data.versions.find((x) => x.id === d.latestVersionId);
                  const name = getUser(data, id)?.name ?? '';
                  return (
                    <tr key={id}>
                      <th scope="row">{name}</th>
                      <td>
                        <span className={styles.st}>
                          <StatusChip status={st} />
                          {v?.late && <Tag>기한 후 제출</Tag>}
                          {st !== 'completed' && <DueBadge state={dueState(mission, st, now)} />}
                        </span>
                      </td>
                      <td className={styles.muted}>{v ? `${v.number}차 · ${formatList(v.submittedAt, now)}` : '—'}</td>
                      <td className={styles.muted}>{v?.files?.length ? `${v.files.length}개` : '—'}</td>
                      <td className={styles.right}>
                        {d ? (
                          <Button size="sm" onClick={() => void navigate({ screen: 'review', missionId: mission.id, memberId: id, filter: st === 'not_submitted' ? undefined : st })} aria-label={`${name} 퀵 리뷰`}>
                            퀵 리뷰
                          </Button>
                        ) : (
                          <Button size="sm" variant="quiet" onClick={() => void navigate({ screen: 'mission', missionId: mission.id })} aria-label={`${name} 미션 보기`}>
                            미션 보기
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p className={styles.muted}>미션이 시작되면({formatList(mission.startsAt!, now)}) 크루원별 진행이 여기에 보여요.</p>
      )}
    </section>
  );
}
