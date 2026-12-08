import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button/Button';
import dialogStyles from '../../components/ConfirmDialog/ConfirmDialog.module.css';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { choiceStyles, ErrorBand, Field } from '../../components/Field/Field';
import {
  accountRows,
  approveSignup,
  cancelRegistration,
  inviteText,
  pendingSignups,
  registerEmails,
  rejectSignup,
  type AccountRow,
} from '../../domain/accounts';
import { FORM_ERROR, type FieldErrors } from '../../domain/commands';
import { CREW_CATEGORIES, CREW_INTRO_MAX, CREW_KEYWORD_LEN, CREW_KEYWORD_MAX, CREW_NAME_MAX } from '../../domain/crewProfile';
import { createCrew, crewMemberRows, crewSummary, END_MEMO_MAX, endMembership, restoreMembership } from '../../domain/crews';
import { getCrew, getUser } from '../../domain/queries';
import { formatDateOnly, formatList } from '../../domain/time';
import { END_REASON_LABEL, ROLE_LABEL, type EndReason, type ID, type User } from '../../domain/types';
import { useDirty, useStore } from '../../state/AppStore';
import { pageStyles as ps } from '../common/Page';
import { CrewProfileEditor } from './CrewProfileEditor';
import styles from './Overview.module.css';

type RoleChoice = 'member' | 'leader';
type CrewOption = { id: ID; name: string };

/**
 * 운영 관리 › 크루 관리 (2026-12-08 견본 16 사용자 확정, 같은 날 가입 관리 탭 분리).
 * 크루 목록 | 크루 상세(정보·구성원·활동 종료). 휴대폰은 목록 → 상세로 바뀌고 '‹ 크루 목록'으로 돌아온다.
 * 크루장 바꾸기·다른 크루로 옮기기·크루 운영 종료는 다음 단계.
 */
export function AccountsPanel({ crewId }: { crewId?: ID }) {
  return (
    <div className={ps.screen}>
      <CrewManager initialCrewId={crewId} />
    </div>
  );
}

/**
 * 운영 관리 › 가입 관리 (2026-12-08 사용자 결정: 크루 관리에서 분리).
 * 승인 대기(있을 때만) · 미리 등록 · 등록 목록(15줄씩). 담당 크루로만 승인·등록한다.
 */
export function SignupsPanel({ presetCrewId }: { presetCrewId?: ID }) {
  const { data, user } = useStore();
  const pending = pendingSignups(data);
  const crews: CrewOption[] = user.managedCrewIds
    .map((id) => getCrew(data, id))
    .filter((c) => !!c)
    .map((c) => ({ id: c.id, name: c.name }));
  return (
    <div className={ps.screen}>
      <section className={ps.group} aria-labelledby="acc-pending-title">
        <h2 className={ps.sectionTitle} id="acc-pending-title">
          승인 대기 <span className="num">{pending.length}</span>명
        </h2>
        {pending.length === 0 ? (
          <div className={ps.panel}>
            <EmptyState title="승인을 기다리는 가입이 없어요" />
          </div>
        ) : (
          <>
            <p className={ps.muted}>구글로 가입했지만 아직 크루가 없는 사람이에요. 크루와 역할을 고르고 승인하세요. (처음 보이는 이름·이메일은 시연용 예시예요)</p>
            <ul className={styles.accList} aria-label="승인 대기">
              {pending.map((u) => (
                <PendingRow key={u.id} target={u} crews={crews} />
              ))}
            </ul>
          </>
        )}
      </section>

      <RegisterForm key={presetCrewId ?? ''} presetCrewId={presetCrewId} crews={crews} />

      <RegistrationList />
    </div>
  );
}

/* ───────────────────────────── 승인 대기 */

function PendingRow({ target, crews }: { target: User; crews: CrewOption[] }) {
  const { user, execute, busy, confirm } = useStore();
  const [crewId, setCrewId] = useState<ID | ''>(crews[0]?.id ?? '');
  const [role, setRole] = useState<RoleChoice>('member');
  const [errors, setErrors] = useState<FieldErrors>({});
  const msg = errors.role || errors.crew || errors[FORM_ERROR];
  return (
    <li className={styles.accRow}>
      <div className={styles.accWho}>
        <strong>{target.name}</strong>
        <span className={ps.muted}>
          {target.email} · {target.signedUpAt ? `${formatList(target.signedUpAt)} 가입` : '가입'}
        </span>
      </div>
      <div className={styles.accControls}>
        <select
          className={ps.select}
          aria-label={`${target.name} 배정 크루`}
          value={crewId}
          onChange={(e) => {
            setCrewId(e.target.value);
            setErrors({});
          }}
        >
          <option value="">크루 고르기</option>
          {crews.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className={ps.select}
          aria-label={`${target.name} 역할`}
          value={role}
          onChange={(e) => {
            setRole(e.target.value as RoleChoice);
            setErrors({});
          }}
        >
          <option value="member">{ROLE_LABEL.member}</option>
          <option value="leader">{ROLE_LABEL.leader}</option>
        </select>
        <Button
          variant="strong"
          size="sm"
          disabled={busy}
          onClick={async () => {
            const out = await execute(
              (d) => approveSignup(d, user.id, target.id, { crewId, role }, new Date().toISOString()),
              (u) => `${u.name}님을 ${crews.find((c) => c.id === u.crewId)?.name ?? ''} ${ROLE_LABEL[role]}으로 승인했어요.`,
            );
            if (out.status === 'invalid') setErrors(out.errors);
          }}
        >
          승인
        </Button>
        <Button
          size="sm"
          disabled={busy}
          onClick={async () => {
            // 2026-12-08 사용자 확정 문구
            const go = await confirm({
              title: `${target.name}님의 가입을 거절할까요?`,
              body: `거절하면 ${target.name}님은 CREW에 합류가 불가능해요. 로그인 시 이용할 수 없는 계정이라고 안내됩니다.`,
              stayLabel: '다시 볼게요',
              goLabel: '거절하기',
            });
            if (!go) return;
            const out = await execute(
              (d) => rejectSignup(d, user.id, target.id, new Date().toISOString()),
              (u) => `${u.name}님의 가입을 거절했어요.`,
            );
            if (out.status === 'invalid') setErrors(out.errors);
          }}
        >
          거절
        </Button>
      </div>
      {msg && <ErrorBand>{msg}</ErrorBand>}
    </li>
  );
}

/* ───────────────────────────── 크루 목록 | 크루 상세 */

function CrewManager({ initialCrewId }: { initialCrewId?: ID }) {
  const { data, user, navigate } = useStore();
  const crews = user.managedCrewIds.map((id) => getCrew(data, id)).filter((c) => !!c);
  const [selId, setSelId] = useState<ID | undefined>(initialCrewId ?? crews[0]?.id);
  const [mode, setMode] = useState<'detail' | 'create'>('detail');
  // 휴대폰: 목록 → 상세. 다른 화면에서 크루를 정해 들어오면 바로 상세
  const [pane, setPane] = useState<'list' | 'detail'>(initialCrewId ? 'detail' : 'list');
  const selected = crews.find((c) => c.id === selId) ?? crews[0];
  const detailRef = useRef<HTMLDivElement>(null);
  const show = (next: 'detail' | 'create', id?: ID) => {
    if (id) setSelId(id);
    setMode(next);
    setPane('detail');
    requestAnimationFrame(() => detailRef.current?.focus({ preventScroll: true }));
  };
  return (
    <section className={ps.group} aria-labelledby="acc-crews-title">
      <h2 className={ps.sectionTitle} id="acc-crews-title">
        크루 <span className="num">{crews.length}</span>개
      </h2>
      <div className={styles.crewSplit} data-pane={pane}>
        <div className={styles.crewListCol}>
          <ul className={styles.crewPick} aria-label="크루 목록">
            {crews.map((c) => {
              const s = crewSummary(data, c);
              const on = mode === 'detail' && selected?.id === c.id;
              return (
                <li key={c.id}>
                  <button type="button" className={styles.crewPickBtn} aria-current={on ? 'true' : undefined} onClick={() => show('detail', c.id)}>
                    <span className={styles.crewPickName}>
                      {c.name}
                      {c.createdAt && <span className={styles.newChip}>새 크루</span>}
                    </span>
                    <span className={styles.crewPickSub}>
                      {s.leaderName ? `크루장 ${s.leaderName}` : '크루장 미정'} · 크루원 {s.members}명
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <Button size="sm" onClick={() => show('create')} aria-pressed={mode === 'create'}>
            + 크루 등록
          </Button>
        </div>
        <div className={styles.crewDetailCol} ref={detailRef} tabIndex={-1} aria-label={mode === 'create' ? '크루 등록' : `${selected?.name ?? ''} 크루 상세`} role="region">
          <button type="button" className={`${styles.linkBtn} ${styles.backToList}`} onClick={() => setPane('list')}>
            ‹ 크루 목록
          </button>
          {mode === 'create' ? (
            <CrewCreateForm onCancel={() => setMode('detail')} onDone={(id) => show('detail', id)} />
          ) : selected ? (
            <CrewDetail
              key={selected.id}
              crewId={selected.id}
              onRegister={() => void navigate({ screen: 'overview', view: 'signups', presetCrewId: selected.id })}
            />
          ) : (
            <EmptyState title="담당 크루가 없어요" />
          )}
        </div>
      </div>
    </section>
  );
}

function CrewCreateForm({ onCancel, onDone }: { onCancel: () => void; onDone: (id: ID) => void }) {
  const { user, execute, busy } = useStore();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [intro, setIntro] = useState('');
  const [keywords, setKeywords] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  useDirty('crew-create', !!(name.trim() || category || intro.trim() || keywords.trim()), '적던 크루 등록 내용은 저장되지 않아요.');
  return (
    <form
      className={`${ps.panelPad} ${ps.form}`}
      noValidate
      aria-labelledby="crew-create-title"
      onSubmit={async (e) => {
        e.preventDefault();
        const out = await execute(
          (d) => createCrew(d, user.id, { name, category, intro, keywords }, new Date().toISOString()),
          (c) => `${c.name} 크루를 등록했어요. 크루장과 크루원을 승인하거나 미리 등록하세요.`,
        );
        if (out.status === 'invalid') setErrors(out.errors);
        else if (out.status === 'saved') {
          setName('');
          setCategory('');
          setIntro('');
          setKeywords('');
          onDone(out.value.id);
        }
      }}
    >
      <h3 className={ps.sectionTitle} id="crew-create-title">
        크루 등록
      </h3>
      {errors[FORM_ERROR] && <ErrorBand>{errors[FORM_ERROR]}</ErrorBand>}
      <Field label="크루 이름" error={errors.name} help={`크루방 큰 제목은 ‘${name.trim() || '이름'} 크루방’이 돼요. ${CREW_NAME_MAX}자 이내`}>
        {(p) => <input {...p} value={name} placeholder="예: 영상 C" onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field label="카테고리" error={errors.category}>
        {(p) => (
          <select {...p} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">고르세요</option>
            {CREW_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="소개 한 줄" optional error={errors.intro} help={`${CREW_INTRO_MAX}자 이내`}>
        {(p) => <input {...p} value={intro} placeholder="예: 주말 근교 여행을 브이로그로" onChange={(e) => setIntro(e.target.value)} />}
      </Field>
      <Field label="활동 키워드" optional error={errors.keywords} help={`쉼표로 나눠 ${CREW_KEYWORD_MAX}개까지, 하나에 ${CREW_KEYWORD_LEN}자 이내`}>
        {(p) => <input {...p} value={keywords} placeholder="예: 브이로그, 근교" onChange={(e) => setKeywords(e.target.value)} />}
      </Field>
      <div className={styles.noteBox}>
        <strong>크루장은 등록한 뒤에 정해요</strong>
        <span>가입 관리의 승인 대기에서 ‘크루장’으로 승인하거나, 미리 등록에서 역할 ‘크루장’으로 등록하세요.</span>
      </div>
      <div className={ps.actions}>
        <Button onClick={onCancel} disabled={busy}>
          취소
        </Button>
        <Button type="submit" variant="strong" busy={busy}>
          크루 등록
        </Button>
      </div>
    </form>
  );
}

function CrewDetail({ crewId, onRegister }: { crewId: ID; onRegister: () => void }) {
  const { data, user, execute, busy, confirm } = useStore();
  const crew = getCrew(data, crewId)!;
  const { active, ended } = crewMemberRows(data, crewId);
  const [ending, setEnding] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className={styles.crewDetailBody}>
      <CrewProfileEditor key={crewId} crewId={crewId} />
      <section className={ps.panelPad} aria-labelledby={`crew-members-${crewId}`}>
        <div className={ps.sectionLead}>
          <h3 className={ps.sectionTitle} id={`crew-members-${crewId}`}>
            구성원{' '}
            <span className={ps.muted}>
              활동 중 <span className="num">{active.length}</span>명{ended.length > 0 && <> · 종료 <span className="num">{ended.length}</span>명</>}
            </span>
          </h3>
          <Button size="sm" onClick={onRegister}>
            구성원 등록
          </Button>
        </div>
        {error && <ErrorBand>{error}</ErrorBand>}
        {active.length + ended.length === 0 ? (
          <EmptyState title="아직 구성원이 없어요">가입 관리에서 이 크루로 승인하거나, [구성원 등록]으로 구글 이메일을 미리 등록하세요.</EmptyState>
        ) : (
          <div className={styles.tableWrap}>
            <table className={`${styles.crewtable} ${styles.memberTable}`} aria-label={`${crew.name} 구성원`}>
              <thead>
                <tr>
                  <th scope="col">이름</th>
                  <th scope="col">역할</th>
                  <th scope="col">함께한 날</th>
                  <th scope="col">상태</th>
                  <th scope="col">
                    <span className="sr-only">할 일</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {active.map(({ user: m, joinedAt }) => (
                  <tr key={m.id}>
                    <td className={styles.memberName} title={m.email}>
                      {m.name}
                    </td>
                    <td>{ROLE_LABEL[m.role]}</td>
                    <td>{joinedAt ? formatDateOnly(joinedAt) : '-'}</td>
                    <td>활동 중</td>
                    <td className={styles.actionCell}>
                      {m.role === 'leader' ? (
                        <span className={ps.muted}>크루장 바꾸기는 다음 단계</span>
                      ) : (
                        <button type="button" className={styles.linkBtn} disabled={busy} onClick={() => setEnding(m)} aria-label={`${m.name} 활동 종료`}>
                          활동 종료
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {ended.map(({ user: m, joinedAt }) => (
                  <tr key={m.id} className={styles.endedRow}>
                    <td className={styles.memberName} title={m.email}>
                      {m.name}
                    </td>
                    <td>{ROLE_LABEL[m.role]}</td>
                    <td>{joinedAt ? formatDateOnly(joinedAt) : '-'}</td>
                    <td>활동 종료{m.endedAt ? ` · ${formatDateOnly(m.endedAt)}` : ''}</td>
                    <td className={styles.actionCell}>
                      <button
                        type="button"
                        className={styles.linkBtn}
                        disabled={busy}
                        aria-label={`${m.name} 다시 활동`}
                        onClick={async () => {
                          const go = await confirm({
                            title: `${m.name}님을 다시 활동으로 바꿀까요?`,
                            body: `${crew.name} 크루에 ${ROLE_LABEL[m.role]}으로 돌아와요. 활동 종료 때 빠졌던 마감 전 미션 대상도 되돌려요.`,
                            stayLabel: '다시 볼게요',
                            goLabel: '다시 활동',
                          });
                          if (!go) return;
                          const out = await execute((d) => restoreMembership(d, user.id, m.id), (u) => `${u.name}님이 다시 활동해요.`);
                          if (out.status === 'invalid') setError(Object.values(out.errors)[0] ?? null);
                          else setError(null);
                        }}
                      >
                        다시 활동
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {ended.length > 0 && (
          <ul className={styles.endNotes}>
            {ended.map(({ user: m }) => (
              <li key={m.id}>
                {m.name}: 사유 ‘{m.endReason ? END_REASON_LABEL[m.endReason] : '-'}’{m.endMemo ? ` · 메모 “${m.endMemo}”` : ''} · 운영자 {getUser(data, m.endedBy ?? '')?.name ?? '-'}
              </li>
            ))}
            <li className={ps.muted}>사유·메모는 운영자에게만 보여요.</li>
          </ul>
        )}
      </section>
      {ending && (
        <EndDialog
          target={ending}
          crewName={crew.name}
          onClose={() => setEnding(null)}
        />
      )}
    </div>
  );
}

/** 활동 종료 확인 창 (견본 16 5번): 무엇이 바뀌는지 + 사유(3개 중 하나) + 메모(선택, 운영자만) */
function EndDialog({ target, crewName, onClose }: { target: User; crewName: string; onClose: () => void }) {
  const { user, execute, busy } = useStore();
  const [reason, setReason] = useState<EndReason | ''>('');
  const [memo, setMemo] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const boxRef = useRef<HTMLFormElement>(null);
  const stayRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const back = document.activeElement;
    stayRef.current?.focus();
    return () => {
      if (back instanceof HTMLElement && document.contains(back)) back.focus();
    };
  }, []);
  return (
    <div className={dialogStyles.overlay} onMouseDown={(e) => e.target === e.currentTarget && stayRef.current?.focus()}>
      <form
        ref={boxRef}
        className={`${dialogStyles.dialog} ${styles.endDialog}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="end-title"
        noValidate
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
            return;
          }
          if (e.key !== 'Tab') return;
          const f = boxRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea');
          if (!f || f.length === 0) return;
          if (e.shiftKey && document.activeElement === f[0]) {
            e.preventDefault();
            f[f.length - 1].focus();
          } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
            e.preventDefault();
            f[0].focus();
          }
        }}
        onSubmit={async (e) => {
          e.preventDefault();
          const out = await execute(
            (d) => endMembership(d, user.id, target.id, { reason, memo }, new Date().toISOString()),
            (u) => `${u.name}님을 활동 종료했어요. 다시 활동은 크루 상세에서 할 수 있어요.`,
          );
          if (out.status === 'invalid') setErrors(out.errors);
          else if (out.status === 'saved') onClose();
        }}
      >
        <h2 id="end-title" className={dialogStyles.title}>
          {target.name}님을 활동 종료할까요?
        </h2>
        <p className={dialogStyles.body}>{crewName} 크루에서 빠져요.</p>
        <ul className={styles.endList}>
          <li>크루방·미션·자료실·커뮤니티를 더 이상 쓸 수 없어요.</li>
          <li>새 미션 대상과 미제출 목록에서 빠져요.</li>
          <li>지금까지 제출·피드백·글은 지우지 않고 남아요.</li>
        </ul>
        {errors[FORM_ERROR] && <ErrorBand>{errors[FORM_ERROR]}</ErrorBand>}
        <fieldset className={styles.endReasons} aria-describedby={errors.reason ? 'end-reason-err' : undefined}>
          <legend className={choiceStyles.label}>사유</legend>
          {(Object.keys(END_REASON_LABEL) as EndReason[]).map((r) => (
            <label key={r} className={styles.endReason}>
              <input
                type="radio"
                name="end-reason"
                value={r}
                checked={reason === r}
                onChange={() => {
                  setReason(r);
                  setErrors((x) => ({ ...x, reason: '' }));
                }}
              />
              {END_REASON_LABEL[r]}
            </label>
          ))}
          {errors.reason && (
            <p className={styles.fieldErr} id="end-reason-err">
              {errors.reason}
            </p>
          )}
        </fieldset>
        <Field label="메모" optional help={`운영자만 봐요. ${END_MEMO_MAX}자 이내`} error={errors.memo} multiline>
          {(p) => <textarea {...p} rows={2} value={memo} placeholder="예: 12/8 카톡으로 요청" onChange={(e) => setMemo(e.target.value)} />}
        </Field>
        <div className={dialogStyles.actions}>
          <Button ref={stayRef} onClick={onClose} disabled={busy}>
            다시 볼게요
          </Button>
          <Button type="submit" variant="strong" busy={busy}>
            활동 종료
          </Button>
        </div>
      </form>
    </div>
  );
}

/* ───────────────────────────── 미리 등록 */

function RegisterForm({ presetCrewId, crews }: { presetCrewId?: ID; crews: CrewOption[] }) {
  const { user, execute, busy } = useStore();
  const [emails, setEmails] = useState('');
  const [crewId, setCrewId] = useState<ID | ''>(presetCrewId ?? crews[0]?.id ?? '');
  const [role, setRole] = useState<RoleChoice>('member');
  const [errors, setErrors] = useState<FieldErrors>({});
  const ref = useRef<HTMLElement>(null);
  useDirty('account-register', emails.trim() !== '', '적던 이메일은 등록되지 않아요.');
  // [구성원 등록]으로 들어오면 미리 등록 칸으로 내려가 이메일 칸에 초점
  useEffect(() => {
    if (!presetCrewId) return;
    ref.current?.scrollIntoView({ block: 'start' });
    ref.current?.querySelector('textarea')?.focus({ preventScroll: true });
  }, [presetCrewId]);
  return (
    <section className={ps.group} aria-labelledby="acc-register-title" ref={ref}>
      <h2 className={ps.sectionTitle} id="acc-register-title">
        미리 등록
      </h2>
      <p className={ps.muted}>구글 이메일을 미리 등록하면, 그 계정은 가입하자마자 승인 없이 그 크루로 들어가요.</p>
      <form
        className={`${ps.panel} ${ps.form}`}
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          const out = await execute(
            (d) => registerEmails(d, user.id, { emails, crewId, role }, new Date().toISOString()),
            (regs) => `${regs.length}명을 등록했어요. 안내 문구를 복사해 보내 주세요.`,
          );
          if (out.status === 'invalid') setErrors(out.errors);
          else if (out.status === 'saved') {
            setEmails('');
            setErrors({});
          }
        }}
      >
        {errors[FORM_ERROR] && <ErrorBand>{errors[FORM_ERROR]}</ErrorBand>}
        <Field label="구글 이메일 (여러 명이면 줄바꿈)" multiline error={errors.emails}>
          {(p) => <textarea {...p} rows={3} value={emails} placeholder={'a.creator@gmail.com\nb.creator@gmail.com'} onChange={(e) => setEmails(e.target.value)} />}
        </Field>
        <div className={styles.accControls}>
          <Field label="크루" error={errors.crew}>
            {(p) => (
              <select {...p} value={crewId} onChange={(e) => setCrewId(e.target.value)}>
                <option value="">크루 고르기</option>
                {crews.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="역할" error={errors.role}>
            {(p) => (
              <select {...p} value={role} onChange={(e) => setRole(e.target.value as RoleChoice)}>
                <option value="member">{ROLE_LABEL.member}</option>
                <option value="leader">{ROLE_LABEL.leader}</option>
              </select>
            )}
          </Field>
        </div>
        <div className={ps.actions}>
          <Button type="submit" variant="strong" disabled={busy}>
            등록
          </Button>
        </div>
      </form>
    </section>
  );
}

/* ───────────────────────────── 등록 목록 (15줄씩) */

const STATUS_LABEL: Record<AccountRow['status'], string> = { joined: '가입 완료', waiting: '가입 대기', rejected: '거절', ended: '활동 종료' };
export const ACCOUNT_PAGE_SIZE = 15;

function RegistrationList() {
  const { data, user, execute, busy, confirm } = useStore();
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  // 최근 것이 1페이지 맨 위
  const rows = [...accountRows(data, user)].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  const pages = Math.max(1, Math.ceil(rows.length / ACCOUNT_PAGE_SIZE));
  const cur = Math.min(page, pages - 1);
  const shown = rows.slice(cur * ACCOUNT_PAGE_SIZE, (cur + 1) * ACCOUNT_PAGE_SIZE);
  const from = cur * ACCOUNT_PAGE_SIZE + 1;
  return (
    <section className={ps.group} aria-labelledby="acc-list-title">
      <div className={ps.sectionLead}>
        <h2 className={ps.sectionTitle} id="acc-list-title">
          등록 목록
        </h2>
        {rows.length > 0 && (
          <span className={ps.muted}>
            전체 <span className="num">{rows.length}</span>명 · {from}–{from + shown.length - 1}
          </span>
        )}
      </div>
      {error && <ErrorBand>{error}</ErrorBand>}
      {rows.length === 0 ? (
        <div className={ps.panel}>
          <EmptyState title="등록한 계정이 없어요" />
        </div>
      ) : (
        <div className={`${ps.panel} ${styles.tableWrap}`}>
          <table className={styles.crewtable} aria-label="등록 목록">
            <thead>
              <tr>
                <th scope="col">구글 이메일</th>
                <th scope="col">크루</th>
                <th scope="col">역할</th>
                <th scope="col">상태</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.key}>
                  <td className={styles.accEmail}>
                    {r.email}
                    {r.name && <span className={ps.muted}> · {r.name}</span>}
                  </td>
                  <td>{r.crewId ? getCrew(data, r.crewId)?.name : '-'}</td>
                  <td>{r.role ? ROLE_LABEL[r.role] : '-'}</td>
                  <td>
                    <span className={styles.accStatus} data-s={r.status}>
                      {STATUS_LABEL[r.status]}
                      {r.status !== 'waiting' && r.at ? ` · ${formatList(r.at)}` : ''}
                    </span>
                    {r.status === 'waiting' && r.registrationId && (
                      <span className={styles.accActions}>
                        <button
                          type="button"
                          className={styles.linkBtn}
                          onClick={async () => {
                            const text = inviteText(data, r);
                            try {
                              await navigator.clipboard.writeText(text);
                              setCopied(r.key);
                              setError(null);
                            } catch {
                              setError(`복사하지 못했어요. 이 문구를 직접 복사해 주세요: ${text}`);
                            }
                          }}
                        >
                          {copied === r.key ? '복사했어요' : '안내 문구 복사'}
                        </button>
                        <button
                          type="button"
                          className={styles.linkBtn}
                          disabled={busy}
                          onClick={async () => {
                            const go = await confirm({
                              title: '이 등록을 취소할까요?',
                              body: `${r.email} 계정은 가입하면 승인 대기로 가요.`,
                              stayLabel: '그대로 둘게요',
                              goLabel: '등록 취소',
                            });
                            if (!go) return;
                            const regId = r.registrationId!;
                            const out = await execute(
                              (d) => cancelRegistration(d, user.id, regId, new Date().toISOString()),
                              () => '등록을 취소했어요.',
                            );
                            if (out.status === 'invalid') setError(Object.values(out.errors)[0] ?? null);
                          }}
                        >
                          등록 취소
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav className={styles.pager} aria-label="등록 목록 페이지">
          <Button size="sm" disabled={cur === 0} onClick={() => setPage(cur - 1)}>
            ‹ 이전
          </Button>
          {Array.from({ length: pages }, (_, i) => (
            <button key={i} type="button" className={styles.pageNum} aria-current={i === cur ? 'page' : undefined} aria-label={`${i + 1}페이지`} onClick={() => setPage(i)}>
              {i + 1}
            </button>
          ))}
          <Button size="sm" disabled={cur === pages - 1} onClick={() => setPage(cur + 1)}>
            다음 ›
          </Button>
        </nav>
      )}
      <p className={ps.muted}>‘안내 문구 복사’로 복사한 글을 운영팀이 카톡·메일로 직접 보내요. 시연판은 실제로 보내지 않아요. 예시 이메일은 모두 시연용이에요.</p>
    </section>
  );
}
