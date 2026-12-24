import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button/Button';
import { ErrorBand } from '../../components/Field/Field';
import { StatusChip } from '../../components/StatusChip/StatusChip';
import { attendanceOf, memberCards, saveAttendance, WEEK_STATE_LABEL, weeklyMissions, weekProgress, type WeekState } from '../../domain/attendance';
import { calendarItems, VISIBILITY_LABEL } from '../../domain/calendar';
import { FORM_ERROR, type FieldErrors } from '../../domain/commands';
import { nudgedToday, sendNudge } from '../../domain/nudge';
import { leaderHandling } from '../../domain/offers';
import { currentWeek, PROGRAM_WEEKS, programOf, weekRange } from '../../domain/program';
import { leaderTodo } from '../../domain/crewRoom';
import { crewMembers, getUser, statusOf } from '../../domain/queries';
import { formatList, kstMonthGrid, kstYmd, todayKst } from '../../domain/time';
import { CrewCalendar } from '../home/CrewCalendar';
import { displayName } from '../../domain/profile';
import { Avatar } from '../profile/Avatar';
import { ProfileSettingsDialog } from '../profile/ProfileSettingsDialog';
import type { ID, User } from '../../domain/types';
import { useStore } from '../../state/AppStore';
import styles from './LeaderRoom.module.css';

/**
 * 견본 21: 크루방 크루장 화면.
 * 가운데: 주차별 안내 → 크루원 카드 → 출석. 오른쪽: 내 프로필 → 이번 주 크루 진행 상황 → 처리할 일 → 크루 일정.
 */
const md = (iso: string) => {
  const { m, d } = kstYmd(iso);
  return `${m}/${d}`;
};
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const dayLabel = (ymd: string) => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}(${WD[new Date(`${ymd}T12:00:00+09:00`).getUTCDay()]})`;

export function WeekProgressPanel({ crewId, now }: { crewId: string; now: string }) {
  const { data, user, execute, busy } = useStore();
  const wp = weekProgress(data, crewId, now);
  const [err, setErr] = useState('');
  if (!wp) return null;
  const total = wp.submitted.length + wp.missing.length;
  const rate = total ? wp.submitted.length / total : 0;
  const c = 2 * Math.PI * 42;
  const mission = wp.missions[0];
  return (
    <section className={styles.panel} aria-labelledby="wk-title">
      <div className={styles.head}>
        <h2 className={styles.title} id="wk-title">
          이번 주 크루 진행 상황
        </h2>
        <span className={styles.meta}>
          {wp.week}주차 · {md(wp.start)} ~ {md(wp.end)} · 매주 월요일에 새로 세요
        </span>
      </div>
      {total === 0 ? (
        <p className={styles.empty}>이번 주에 마감되는 미션이 없어요.</p>
      ) : (
        <div className={styles.wk}>
          <div className={styles.ring} role="img" aria-label={`이번 주 제출 ${total}명 중 ${wp.submitted.length}명`}>
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="42" fill="none" stroke="#FDECEC" strokeWidth="12" />
              {rate > 0 && <circle cx="50" cy="50" r="42" fill="none" stroke="#1E7A45" strokeWidth="12" strokeDasharray={`${rate * c} ${c}`} transform="rotate(-90 50 50)" />}
            </svg>
            <div className={styles.ringIn}>
              <b className="num">
                {wp.submitted.length}/{total}
              </b>
              <span>제출</span>
            </div>
          </div>
          <div className={styles.wkInfo}>
            {wp.missions.map((m) => (
              <p key={m.id} className={styles.wkMission}>
                <b>{m.title}</b> <span className={styles.meta}>· 마감 {formatList(m.dueAt)}</span>
              </p>
            ))}
            <ul className={styles.wkList}>
              <li>
                <span className={styles.chip} data-k="done">
                  제출 {wp.submitted.length}
                </span>
                {wp.submitted.map((u) => displayName(u)).join(' · ') || '아직 없어요'}
              </li>
              {wp.missing.length > 0 && (
                <li>
                  <span className={styles.chip} data-k="miss">
                    미제출 {wp.missing.length}
                  </span>
                  {wp.missing.map((u) => displayName(u)).join(' · ')}
                  {mission && mission.dueAt > now && (
                    <Button
                      size="sm"
                      busy={busy}
                      disabled={nudgedToday(data, mission.id, now)}
                      onClick={async () => {
                        const out = await execute((d) => sendNudge(d, user.id, mission.id, new Date().toISOString()), () => '미제출 크루원에게 재촉 알림을 보냈어요.');
                        setErr(out.status === 'invalid' ? out.errors[FORM_ERROR] ?? '' : '');
                      }}
                    >
                      {nudgedToday(data, mission.id, now) ? '오늘 재촉함' : '재촉 알림'}
                    </Button>
                  )}
                </li>
              )}
            </ul>
            {err && <p className={styles.err}>{err}</p>}
          </div>
        </div>
      )}
    </section>
  );
}

function ChannelLine({ channel }: { channel?: string }) {
  if (!channel) return <p className={styles.chLine}><span className={styles.chName} data-none>채널 정보 없음</span></p>;
  const [platform, ...rest] = channel.split(' · ');
  const name = rest.join(' · ');
  return (
    <p className={styles.chLine} title={channel}>
      {name ? (
        <>
          <span className={styles.chTag}>{platform}</span>
          <span className={styles.chName}>{name}</span>
        </>
      ) : (
        <span className={styles.chName}>{platform}</span>
      )}
    </p>
  );
}

const WEEK_KIND: Record<WeekState, string> = { done: 'done', wait: 'wait', revision: 'wait', miss: 'miss', none: 'none' };

export function MemberCardsSection({ crewId, now }: { crewId: string; now: string }) {
  const { data } = useStore();
  const cards = memberCards(data, crewId, now);
  const [open, setOpen] = useState<User | null>(null);
  return (
    <section className={styles.panel} aria-labelledby="mem-title">
      <div className={styles.head}>
        <h2 className={styles.title} id="mem-title">
          크루원
        </h2>
        <span className={styles.meta}>한 명씩 보고, 낸 것을 바로 확인해요</span>
      </div>
      <ul className={styles.mems} aria-label="크루원 카드">
        {cards.map((c) => (
          <li key={c.member.id} className={styles.mem}>
            <div className={styles.memHead}>
              <Avatar user={c.member} size={32} />
              <b className={styles.memName}>{displayName(c.member)}</b>
            </div>
            {/* 견본 21 4차: 채널은 '플랫폼 칩 + 이름 한 줄'. 길면 …로 줄이고, 마우스를 올리거나 [제출물 보기]에서 전체를 본다 */}
            <ChannelLine channel={c.member.channel} />
            <dl className={styles.kv}>
              <div>
                <dt>출석</dt>
                <dd className="num">{c.recorded ? `${c.attended}/${c.recorded}회` : '기록 전'}</dd>
              </div>
              <div>
                <dt>광고 제안</dt>
                <dd className="num">{c.offers}건</dd>
              </div>
              <div>
                <dt>제출</dt>
                <dd className="num">{c.submissions}건</dd>
              </div>
            </dl>
            <div className={styles.memFoot}>
              <span className={styles.chip} data-k={WEEK_KIND[c.week]}>
                {WEEK_STATE_LABEL[c.week]}
              </span>
              <Button size="sm" onClick={() => setOpen(c.member)} aria-label={`${displayName(c.member)} 제출물 보기`}>
                제출물 보기
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {open && <SubmissionsDialog crewId={crewId} member={open} now={now} onClose={() => setOpen(null)} />}
    </section>
  );
}

function SubmissionsDialog({ crewId, member, now, onClose }: { crewId: string; member: User; now: string; onClose: () => void }) {
  const { data, navigate } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const back = useRef<Element | null>(null);
  useEffect(() => {
    back.current = document.activeElement;
    ref.current?.querySelector<HTMLButtonElement>('button')?.focus();
    return () => {
      const el = back.current;
      if (el instanceof HTMLElement && document.contains(el)) el.focus();
    };
  }, []);
  const weeks = weeklyMissions(data, crewId, now);
  return (
    <div className={styles.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="sub-dlg-title" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <div className={styles.head}>
          <h2 id="sub-dlg-title" className={styles.title}>
            {displayName(member)} 제출물
          </h2>
          <Button size="sm" variant="quiet" onClick={onClose}>
            닫기
          </Button>
        </div>
        {member.channel && <p className={styles.meta}>{member.channel}</p>}
        <ul className={styles.subWeeks}>
          {weeks.map((w) => {
            const mine = w.missions.filter((m) => m.targetIds.includes(member.id));
            return (
              <li key={w.week}>
                <b>{w.week}주차</b>
                {mine.length === 0 ? (
                  <span className={styles.meta}> 미션 없는 주</span>
                ) : (
                  mine.map((m) => {
                    const st = statusOf(data, m.id, member.id);
                    return (
                      <div key={m.id} className={styles.subRow}>
                        <StatusChip status={st} /> {m.title}
                        {st !== 'not_submitted' && (
                          <Button size="sm" onClick={() => void navigate({ screen: 'review', missionId: m.id, memberId: member.id, filter: st })}>
                            퀵 리뷰로
                          </Button>
                        )}
                      </div>
                    );
                  })
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export function AttendanceSection({ crewId, now }: { crewId: string; now: string }) {
  const { data, user, execute, busy } = useStore();
  const program = programOf(data, crewId);
  const cur = program ? currentWeek(program, now) : 1;
  const members = crewMembers(data, crewId).filter((m) => m.role === 'member');
  const records = attendanceOf(data, crewId);
  const [tab, setTab] = useState<'check' | 'all'>('check');
  const [week, setWeek] = useState(cur);
  const rec = records.find((r) => r.week === week);
  const [marks, setMarks] = useState<Record<ID, 'present' | 'absent' | ''>>(() => Object.fromEntries(members.map((m) => [m.id, rec?.marks[m.id] ?? ''])));
  const [day, setDay] = useState(rec?.meetingOn ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const pickWeek = (w: number) => {
    const r = records.find((x) => x.week === w);
    setWeek(w);
    setMarks(Object.fromEntries(members.map((m) => [m.id, r?.marks[m.id] ?? ''])));
    setDay(r?.meetingOn ?? '');
    setErrors({});
  };
  const weeks = Array.from({ length: PROGRAM_WEEKS }, (_, i) => i + 1);
  return (
    <section className={styles.panel} aria-labelledby="att-title">
      <div className={styles.head}>
        <h2 className={styles.title} id="att-title">
          출석
        </h2>
        <div className={styles.seg} role="tablist" aria-label="출석 보기">
          <button type="button" role="tab" aria-selected={tab === 'check'} onClick={() => setTab('check')}>
            주차별 체크
          </button>
          <button type="button" role="tab" aria-selected={tab === 'all'} onClick={() => setTab('all')}>
            모아 보기
          </button>
        </div>
      </div>
      {tab === 'check' ? (
        <form
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            const out = await execute((d) => saveAttendance(d, user.id, crewId, { week, meetingOn: day, marks }, new Date().toISOString()), () => `${week}주차 출석을 저장했어요.`);
            setErrors(out.status === 'invalid' ? out.errors : {});
          }}
        >
          {errors[FORM_ERROR] && <ErrorBand>{errors[FORM_ERROR]}</ErrorBand>}
          <div className={styles.attTop}>
            <label className={styles.fld}>
              주차
              <select value={week} onChange={(e) => pickWeek(Number(e.target.value))}>
                {weeks.map((w) => (
                  <option key={w} value={w} disabled={w > cur}>
                    {w}주차{w === cur ? ' (이번 주)' : w > cur ? ' · 아직' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.fld}>
              모임 날짜<small>(선택)</small>
              <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
            </label>
          </div>
          <ul className={styles.attList}>
            {members.map((m) => (
              <li key={m.id}>
                <span className={styles.nm}>{displayName(m)}</span>
                <span className={styles.tog} role="group" aria-label={`${displayName(m)} 출석`}>
                  <button type="button" data-v="y" aria-pressed={marks[m.id] === 'present'} onClick={() => setMarks({ ...marks, [m.id]: 'present' })}>
                    참석
                  </button>
                  <button type="button" data-v="n" aria-pressed={marks[m.id] === 'absent'} onClick={() => setMarks({ ...marks, [m.id]: 'absent' })}>
                    불참
                  </button>
                </span>
              </li>
            ))}
          </ul>
          {(errors.marks || errors.week || errors.meetingOn) && <p className={styles.err}>{errors.marks ?? errors.week ?? errors.meetingOn}</p>}
          {/* 출석 칸 줄이기: 저장 줄도 작게, 저장 시각은 왼쪽 · 버튼은 오른쪽 */}
          <div className={styles.attFoot}>
            {rec ? <span className={`${styles.meta} ${styles.attSaved}`}>{formatList(rec.updatedAt)} 저장됨 · 다시 저장하면 고쳐져요</span> : <span />}
            <Button type="submit" size="sm" variant="strong" busy={busy}>
              출석 저장
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div className={styles.tblWrap}>
            <table className={styles.att}>
              <thead>
                <tr>
                  <th scope="col">크루원</th>
                  {weeks.map((w) => (
                    <th key={w} scope="col" data-cur={w === cur || undefined}>
                      {w}주
                    </th>
                  ))}
                  <th scope="col">합계</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const rows = records.filter((r) => r.marks[m.id]);
                  return (
                    <tr key={m.id}>
                      <th scope="row">{displayName(m)}</th>
                      {weeks.map((w) => {
                        const v = records.find((r) => r.week === w)?.marks[m.id];
                        return (
                          <td key={w} data-v={v}>
                            {v === 'present' ? '✓' : v === 'absent' ? '✕' : w > cur ? '·' : ''}
                            {v && <span className="sr-only">{v === 'present' ? '참석' : '불참'}</span>}
                          </td>
                        );
                      })}
                      <td className="num">
                        <b>
                          {rows.filter((r) => r.marks[m.id] === 'present').length}/{rows.length}
                        </b>
                      </td>
                    </tr>
                  );
                })}
                <tr>
                  <th scope="row" className={styles.meta}>
                    모임 날짜
                  </th>
                  {weeks.map((w) => {
                    const d = records.find((r) => r.week === w)?.meetingOn;
                    return (
                      <td key={w} className={styles.small}>
                        {d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : ''}
                      </td>
                    );
                  })}
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          <p className={styles.meta}>✓ 참석 · ✕ 불참 · 빈칸 기록 전. 지난 주차도 '주차별 체크'에서 고칠 수 있어요.</p>
        </>
      )}
    </section>
  );
}

export function LeaderTodoPanel({ crewId, now }: { crewId: string; now: string }) {
  const { data, navigate } = useStore();
  const todo = leaderTodo(data, crewId, now);
  const name = (id: string) => (getUser(data, id) ? displayName(getUser(data, id)!) : '');
  return (
    <section className={styles.panel} aria-labelledby="todo-title">
      <div className={styles.head}>
        <h2 className={styles.title} id="todo-title">
          처리할 일
        </h2>
      </div>
      <ul className={styles.rows}>
        <li className={styles.rowHead}>
          <span className={styles.chip} data-k="wait">
            검토 대기 {todo.reviews.length}
          </span>
        </li>
        {todo.reviews.length === 0 && <li className={styles.meta}>지금 검토할 제출물이 없어요.</li>}
        {todo.reviews.slice(0, 5).map((r) => (
          <li key={`${r.mission.id}-${r.memberId}`} className={styles.row}>
            <span className={styles.rt}>
              <b>
                {name(r.memberId)} · {r.mission.title}
              </b>
              <span className={styles.meta}>
                {r.versionNumber}차 제출 · {formatList(r.submittedAt)}
              </span>
            </span>
            <Button size="sm" onClick={() => void navigate({ screen: 'review', missionId: r.mission.id, memberId: r.memberId })}>
              퀵 리뷰
            </Button>
          </li>
        ))}
        <li className={styles.rowHead}>
          <span className={styles.chip} data-k="none">
            답변 대기 {todo.questions.length}
          </span>
        </li>
        {todo.questions.length === 0 && <li className={styles.meta}>답변을 기다리는 질문이 없어요.</li>}
        {todo.questions.slice(0, 5).map((q) => (
          <li key={q.id} className={styles.row}>
            <span className={styles.rt}>
              <b>
                {name(q.authorId)} · {q.title}
              </b>
              <span className={styles.meta}>Q&amp;A · {formatList(q.createdAt)}</span>
            </span>
            <Button size="sm" onClick={() => void navigate({ screen: 'qna', crewId, postId: q.id })}>
              답변하기
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function WeeklyMissionsPanel({ crewId, now }: { crewId: string; now: string }) {
  const { data, navigate, setListFilter } = useStore();
  const rows = weeklyMissions(data, crewId, now);
  const targets = (ids: string[]) => ids.length;
  return (
    <section className={styles.panel} aria-labelledby="wm-title">
      <div className={styles.head}>
        <h2 className={styles.title} id="wm-title">
          주차별 안내
        </h2>
        <Button
          size="sm"
          variant="quiet"
          onClick={() => {
            setListFilter('all');
            void navigate({ screen: 'missions', crewId });
          }}
        >
          미션 전체 보기
        </Button>
      </div>
      <ul className={styles.rows}>
        {rows.map((w) => (
          <li key={w.week} className={styles.row} data-now={w.current || undefined}>
            <span className={styles.wkTag} data-off={!w.current || undefined}>
              {w.week}주차
            </span>
            {w.missions.length === 0 ? (
              <span className={`${styles.rt} ${styles.meta}`}>미션 없는 주</span>
            ) : (
              <span className={styles.rt}>
                {w.missions.map((m) => {
                  const done = m.targetIds.filter((id) => statusOf(data, m.id, id) !== 'not_submitted').length;
                  return (
                    <button key={m.id} type="button" className={styles.mLink} onClick={() => void navigate({ screen: 'mission', missionId: m.id })}>
                      <b>{m.title}</b>
                      <span className={styles.meta}>
                        마감 {formatList(m.dueAt)} · 제출 {done}/{targets(m.targetIds)}명
                      </span>
                    </button>
                  );
                })}
              </span>
            )}
            {w.missions.length > 0 && (
              <span className={styles.chip} data-k={w.missions.every((m) => m.dueAt < now) ? 'done' : 'new'}>
                {w.missions.every((m) => m.dueAt < now) ? '마감 지남' : '진행 중'}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 견본 21 3차: 크루장 내 프로필 (오른쪽 칸 맨 위) */
export function LeaderProfilePanel({ crewId }: { crewId: string }) {
  const { data, user, navigate } = useStore();
  const [editing, setEditing] = useState(false);
  const crew = data.crews.find((c) => c.id === crewId);
  const members = crewMembers(data, crewId).filter((m) => m.role === 'member').length;
  const mine = data.offerRecipients.filter((r) => r.userId === user.id);
  // 아직 크루원에게 넘기지 않은(크루장 처리 전) 제안
  const open = mine.filter((r) => {
    const o = data.offers.find((x) => x.id === r.offerId);
    return o && !o.cancelledAt && leaderHandling(data, r) === 'none';
  }).length;
  return (
    <section className={styles.panel} aria-labelledby="me-title">
      <div className={styles.me}>
        <Avatar user={user} size={52} tone="ink" />
        <span className={styles.meText}>
          <span className={styles.meNameRow}>
            <b id="me-title">{displayName(user)}</b>
            {/* 견본 21 10차: 프로필 설정 = 이름 옆 톱니바퀴 */}
            <button type="button" className={styles.gear} aria-label="프로필 설정" title="프로필 설정" onClick={() => setEditing(true)}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
              </svg>
            </button>
          </span>
          <span className={styles.meta}>크루장 · {crew?.name} 크루</span>
          {user.channel && <span className={styles.ch}>{user.channel}</span>}
        </span>
      </div>
      <dl className={styles.kv}>
        <div>
          <dt>내 크루원</dt>
          <dd className="num">{members}명</dd>
        </div>
        <div>
          <dt>받은 광고 제안</dt>
          <dd className="num">
            {mine.length}건{open ? ` · 처리 전 ${open}` : ''}
          </dd>
        </div>
      </dl>
      <Button size="sm" variant="quiet" onClick={() => void navigate({ screen: 'my-proposals' })}>
        광고 제안 보기
      </Button>
      {editing && <ProfileSettingsDialog onClose={() => setEditing(false)} />}
    </section>
  );
}

/** 견본 21 3차: 크루 일정 = 작은 달력 + 이번 주 목록. 달력을 누르면 큰 달력을 창으로 띄운다(일정 추가도 거기서) */
export function WeekSchedulePanel({ crewId, now }: { crewId: string; now: string }) {
  const { data, user } = useStore();
  /** 큰 달력 창: false = 닫힘, 문자열 = 그 날짜를 골라 연다 */
  const [big, setBig] = useState<string | false>(false);
  const program = programOf(data, crewId);
  const items = calendarItems(data, user, crewId, now);
  const g = kstMonthGrid(now);
  const ym = `${g.year}-${String(g.month).padStart(2, '0')}`;
  const kinds = (d: number) => new Set(items.filter((i) => i.day === `${ym}-${String(d).padStart(2, '0')}`).map((i) => i.kind));
  const lead = (g.firstDow + 6) % 7;
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: g.days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  let s1 = todayKst(now);
  let e1 = s1;
  if (program) {
    const r = weekRange(program, currentWeek(program, now));
    s1 = todayKst(r.start);
    e1 = todayKst(r.end);
  }
  const week = items.filter((i) => i.day >= s1 && i.day <= e1);
  return (
    <section className={styles.panel} aria-labelledby="sch-title">
      <div className={styles.head}>
        <h2 className={styles.title} id="sch-title">
          크루 일정
        </h2>
        <span className={styles.meta}>
          {g.year}년 {g.month}월
        </span>
      </div>
      {/* 견본 21 10차: 날짜를 누르면 그 날짜로, 아래 버튼을 누르면 오늘로 큰 달력 창을 연다 */}
      <div className={styles.miniCal}>
        <span className={styles.mcGrid}>
          {['월', '화', '수', '목', '금', '토', '일'].map((d) => (
            <span key={d} className={styles.mcDow} aria-hidden="true">
              {d}
            </span>
          ))}
          {cells.map((d, i) => {
            if (!d) return <span key={i} />;
            const k = kinds(d);
            return (
              <button
                type="button"
                key={i}
                className={styles.mcDay}
                data-today={d === g.today || undefined}
                aria-label={`${g.month}월 ${d}일${k.size ? ' 일정 있음' : ''} — 크게 보기`}
                onClick={() => setBig(`${ym}-${String(d).padStart(2, '0')}`)}
              >
                {d}
                <span className={styles.mcDots} aria-hidden="true">
                  {k.has('crew') && <i data-k="crew" />}
                  {k.has('due') && <i data-k="due" />}
                  {k.has('private') && <i data-k="private" />}
                  {k.has('admin') && <i data-k="admin" />}
                </span>
              </button>
            );
          })}
        </span>
        <button type="button" className={styles.mcHint} onClick={() => setBig(todayKst(now))}>
          눌러서 확대·일정 등록 ↗
        </button>
      </div>
      <p className={styles.sub}>이번 주</p>
      {week.length === 0 ? (
        <p className={styles.meta}>이번 주 일정이 없어요.</p>
      ) : (
        <ul className={styles.mini}>
          {week.map((i) => (
            <li key={i.id}>
              <span className={styles.dd}>{dayLabel(i.day)}</span>
              <span className={styles.rt}>
                <b>{i.title}</b>
                {i.time && <span className={styles.meta}>{i.time}</span>}
              </span>
              <span className={styles.chip} data-k={i.kind === 'due' ? 'miss' : i.kind === 'crew' ? 'pub' : 'none'}>
                {i.kind === 'due' ? '마감' : VISIBILITY_LABEL[i.kind]}
              </span>
            </li>
          ))}
        </ul>
      )}
      {big && <CalendarPopup crewId={crewId} day={big} onClose={() => setBig(false)} />}
    </section>
  );
}

function CalendarPopup({ crewId, day, onClose }: { crewId: string; day: string; onClose: () => void }) {
  const { user } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const back = useRef<Element | null>(null);
  useEffect(() => {
    back.current = document.activeElement;
    ref.current?.querySelector<HTMLButtonElement>('button')?.focus();
    return () => {
      const el = back.current;
      if (el instanceof HTMLElement && document.contains(el)) el.focus();
    };
  }, []);
  return (
    <div className={styles.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        className={`${styles.dialog} ${styles.bigCal}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cal-pop-title"
        onKeyDown={(e) => {
          // 안쪽 '일정 추가' 창이 열려 있으면 그 창만 닫히게 한다
          if (e.key === 'Escape' && !(e.target as HTMLElement).closest('[aria-labelledby="cal-add-title"]')) onClose();
        }}
      >
        <div className={styles.head}>
          <h2 id="cal-pop-title" className={styles.title}>
            달력 확대 · 일정 등록
          </h2>
          <Button size="sm" variant="quiet" onClick={onClose}>
            닫기
          </Button>
        </div>
        <CrewCalendar user={user} crewId={crewId} editable initialDay={day} />
      </div>
    </div>
  );
}
