import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button/Button';
import { choiceStyles, ErrorBand, Field } from '../../components/Field/Field';
import {
  accountStatus,
  completeSignup,
  googleSignIn,
  accountLabel,
  isActiveAccount,
  type SignupInput,
} from '../../domain/accounts';
import { FORM_ERROR, type FieldErrors } from '../../domain/commands';
import { getCrew } from '../../domain/queries';
import { ROLE_LABEL, type AppData, type Role, type User } from '../../domain/types';
import { useDirty, useStore } from '../../state/AppStore';
import { HOME, type LoginReason, type Route } from '../../state/routes';
import styles from './Public.module.css';

const ROLES: { role: Role; desc: string }[] = [
  { role: 'member', desc: '배정된 미션을 제출하고 피드백을 반영해요' },
  { role: 'leader', desc: '미션을 등록하고 제출물을 검토해요' },
  { role: 'admin', desc: '담당 크루의 현황과 개인 활동을 조회해요' },
];

/** 로그인 안내 문구. 대상의 이름·미션 제목은 넣지 않는다 (N-03) */
const REASON_TEXT: Record<LoginReason, string> = {
  protected: '로그인이 필요한 화면이에요. 로그인하면 홈에서 선택했던 화면으로 이동할 수 있어요.',
  crew: '크루 활동은 로그인한 크루원·크루장이 이용해요. 로그인하면 내 크루로 바로 갈 수 있어요.',
  feedback:
    '알림의 피드백은 받는 사람 계정으로 로그인해야 열 수 있어요. 해당 계정으로 로그인하면 홈에 ‘선택했던 피드백 보기’가 보여요.',
  switch: '다른 계정을 고르면 지금 계정 대신 새 계정으로 홈에 돌아가요. 취소하면 지금 계정과 화면을 그대로 유지해요.',
};

function accountSummary(data: AppData, u: User) {
  if (u.role === 'admin') {
    return `담당 크루: ${u.managedCrewIds.map((id) => getCrew(data, id)?.name).join(', ')}`;
  }
  const crew = getCrew(data, u.crewId);
  return crew ? `소속: ${crew.name} 크루 (${ROLE_LABEL[u.role]})` : '소속 크루 없음';
}

type Step = { kind: 'start' } | { kind: 'finish'; email: string; crewName?: string } | { kind: 'rejected' };

/**
 * 로그인 (2026-12-08 사용자 확정 견본 15). 구글 계정만 쓴다(2026-12-02 결정).
 * 시연판에는 서버가 없어 [Google로 계속하기]가 '시연용 구글 계정 고르기' 창을 띄운다. 실제 구글 연결은 AX랩 서버에서.
 * 처음 보는 이메일 → 가입 마무리 → (미리 등록됐으면 바로 크루, 아니면 승인 대기). 거절된 계정 → 안내만.
 * 아래 '시연용 빠른 로그인'(접힘)은 테스트용으로 지금까지의 역할 → 시연 계정 고르기를 그대로 둔다. 실제 서비스에는 없다.
 */
export function LoginPage({ route }: { route: Extract<Route, { screen: 'login' }> }) {
  const { session } = useStore();
  const [step, setStep] = useState<Step>({ kind: 'start' });
  const [chooser, setChooser] = useState(false);

  if (step.kind === 'finish') return <SignupFinish email={step.email} crewName={step.crewName} onBack={() => setStep({ kind: 'start' })} />;
  if (step.kind === 'rejected') return <Rejected onBack={() => setStep({ kind: 'start' })} />;

  return (
    <div className={styles.loginWrap}>
      <div className={styles.loginCard} aria-labelledby="login-title" role="region">
        <div className={styles.loginHead}>
          <h1 className={styles.pageTitle} id="login-title">
            CREW 로그인
          </h1>
          <p className={styles.lead2}>구글 계정으로 시작해요.</p>
        </div>
        {route.reason && <p className={styles.notice}>{REASON_TEXT[route.reason]}</p>}
        {session && (
          <p className={styles.small}>
            지금 계정: {session.name} · {accountLabel(session)}
          </p>
        )}
        <div className={styles.googleBlock}>
          <button type="button" className={styles.googleBtn} onClick={() => setChooser(true)} aria-haspopup="dialog">
            <span className={styles.gIcon} aria-hidden="true" />
            Google로 계속하기
          </button>
          <p className={styles.small}>처음이면 가입한 뒤 운영팀 승인을 거쳐요.</p>
        </div>
        <QuickLogin route={route} />
        <p className={`${styles.small} ${styles.terms}`}>계속하면 CREW 이용약관과 개인정보 처리방침을 확인한 것으로 봐요.</p>
      </div>
      {chooser && <GoogleChooser onClose={() => setChooser(false)} onFinish={(email, crewName) => setStep({ kind: 'finish', email, crewName })} onRejected={() => setStep({ kind: 'rejected' })} />}
    </div>
  );
}

/**
 * 2026-12-08 사용자 확정: 구글 창은 민지(크루원)·지훈(크루장)·서연(관리자) + 승인 대기 예시만 보인다.
 * 나머지 예시 계정은 데이터에 그대로 있고(관리자·크루장 화면은 그대로) 접힌 '시연용 빠른 로그인'으로 모두 들어갈 수 있다.
 * 활동 중이 아닌 계정(승인 대기·거절·활동 종료)과 시연 중 새로 가입한 계정은 그대로 보인다.
 */
const CHOOSER_HIDDEN = new Set(['user-junho', 'user-haneul', 'user-sora', 'user-yuna', 'user-yujin']);
const GMAIL = '@gmail.com';
/** 2026-12-08 사용자 결정: 하윤 계정만 '로그아웃됨'(비밀번호를 한 번 더 물음). 상태(승인 대기·승인됨·거절)와 관계없이 늘 같다. 나머지는 바로 로그인 */
const LOGGED_OUT_ID = 'user-hayun';
const DEFAULT_RECENT = 'minji.creator@gmail.com';
/** 작은 창에 보일 '최근 계정' (이 브라우저에서 구글 창으로 마지막에 로그인한 계정). 시연 편의 정보라 저장 실패는 무시한다 */
const RECENT_KEY = 'crew-prototype-v2/recent-google';
function readRecent(): string | null {
  try {
    return window.localStorage.getItem(RECENT_KEY);
  } catch {
    return null;
  }
}
function saveRecent(email: string) {
  try {
    window.localStorage.setItem(RECENT_KEY, email);
  } catch {
    // 저장하지 못해도 로그인은 그대로
  }
}

type GAccount = { email: string; name: string; role?: string; loggedOut: boolean };
type GView = { kind: 'pop' } | { kind: 'list' } | { kind: 'email' } | { kind: 'pw'; email: string; name?: string; back: 'list' | 'email' };

/**
 * 시연용 구글 로그인 창 (2026-12-08 사용자 확정 견본 19 안 A). 진짜 구글 창이 아니다.
 *   [Google로 계속하기] → 작은 계정 확인 창(최근 계정 1개 + [다른 계정 사용] [취소])
 *   [다른 계정 사용] → '계정을 선택하세요.' 창: 하윤만 '로그아웃됨' → 비밀번호, 나머지는 바로 로그인
 *   '다른 계정 사용' → 이메일(앞부분만, @gmail.com 고정) → 비밀번호 → 그다음은 예전과 같다(있는 계정 로그인 · 처음이면 가입 절차 진행)
 * 비밀번호는 확인도 저장도 하지 않는다(서버가 없는 시연판). 실제 서비스는 구글 창이 뜨고 CREW는 비밀번호를 받지 않는다.
 */
function GoogleChooser({ onClose, onFinish, onRejected }: { onClose: () => void; onFinish: (email: string, crewName?: string) => void; onRejected: () => void }) {
  const { data, login } = useStore();
  const [view, setView] = useState<GView>({ kind: 'pop' });
  const [idPart, setIdPart] = useState('');
  const [pw, setPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    boxRef.current?.querySelector<HTMLElement>('input, button')?.focus();
  }, [view.kind]);
  const accounts: GAccount[] = data.users
    .filter((u) => u.email && !(CHOOSER_HIDDEN.has(u.id) && isActiveAccount(u)))
    .map((u) => ({ email: u.email!, name: u.name, role: isActiveAccount(u) && u.role !== 'member' ? ROLE_LABEL[u.role] : undefined, loggedOut: u.id === LOGGED_OUT_ID }))
    .sort((a, b) => Number(a.loggedOut) - Number(b.loggedOut));
  const recentEmail = [readRecent(), DEFAULT_RECENT].find((e) => e && data.users.some((u) => u.email === e));
  const recent = recentEmail ? data.users.find((u) => u.email === recentEmail) : undefined;

  const go = (next: GView) => {
    setError(null);
    setPw('');
    setShowPw(false);
    setView(next);
  };
  const pick = (value: string) => {
    const out = googleSignIn(data, value);
    if (out.kind === 'invalid') {
      setError('이메일 주소를 확인해 주세요.');
      return;
    }
    saveRecent(out.kind === 'finish' ? out.email : value.trim().toLowerCase());
    if (out.kind === 'rejected') return onRejected();
    if (out.kind === 'finish') return onFinish(out.email, out.registration ? (getCrew(data, out.registration.crewId)?.name ?? undefined) : undefined);
    const r = login(out.user.id, out.user.role);
    if (!r.ok) setError(r.error);
  };
  const choose = (a: GAccount) => (a.loggedOut ? go({ kind: 'pw', email: a.email, name: a.name, back: 'list' }) : pick(a.email));
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
  };

  if (view.kind === 'pop') {
    return (
      <div className={styles.gOverlay} data-pos="corner" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div ref={boxRef} className={styles.gPop} role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={onKey}>
          <div className={styles.gPopArt} aria-hidden="true">
            <span className={styles.gIconBig} />
          </div>
          <h2 className={styles.gPopTitle} id={titleId}>
            google.com(으)로 CREW 계속하기
          </h2>
          <p className={styles.gPopQ}>계속하려면 계정을 선택하세요</p>
          {recent && (
            <button type="button" className={styles.gPopAcc} onClick={() => choose({ email: recent.email!, name: recent.name, loggedOut: recent.id === LOGGED_OUT_ID })}>
              <span className={styles.gAv} aria-hidden="true">
                {recent.name.slice(0, 1)}
              </span>
              <span className={styles.gText}>
                <b>{recent.name}</b>
                <span>{recent.email} (예시)</span>
              </span>
              <span aria-hidden="true">›</span>
            </button>
          )}
          {error && <p className={styles.gErr}>{error}</p>}
          <div className={styles.gPopBtns}>
            <button type="button" className={styles.gPill} onClick={() => go({ kind: 'list' })}>
              다른 계정 사용
            </button>
            <button type="button" className={styles.gPill} onClick={onClose}>
              취소
            </button>
          </div>
          <p className={styles.gDemo}>
            <span className={styles.demoChip}>시연용</span> 진짜 구글 창이 아니에요. 이 브라우저에서 마지막으로 로그인한 계정이 보여요.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.gOverlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={boxRef} className={styles.gDialog} role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={onKey}>
        <div className={styles.gBar}>
          <span className={styles.gIconSm} aria-hidden="true" />
          <span>로그인 - Google 계정</span>
          <span className={styles.demoChip}>시연용</span>
          <button type="button" className={styles.gClose} onClick={onClose} aria-label="창 닫기">
            ✕
          </button>
        </div>
        <p className={styles.gAddr}>시연용 가상 창 · 실제 구글 주소로 연결되지 않아요</p>
        <div className={styles.gBody}>
          <span className={styles.gIconBig} aria-hidden="true" />
          {view.kind === 'list' && (
            <>
              <h2 className={styles.gTitle} id={titleId}>
                계정을 선택하세요.
              </h2>
              <p className={styles.gTo}>CREW(으)로 이동</p>
              <ul className={styles.gList} aria-label="시연용 구글 계정">
                {accounts.map((a) => (
                  <li key={a.email}>
                    <button type="button" className={styles.gAcc} onClick={() => choose(a)}>
                      <span className={styles.gAv} aria-hidden="true">
                        {a.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span className={styles.gText}>
                        <b>
                          {a.name}
                          {a.role && <span className={styles.gRole}> {a.role}</span>}
                        </b>
                        <span>{a.email} (예시)</span>
                      </span>
                      {a.loggedOut && <span className={styles.gOut}>로그아웃됨</span>}
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" className={styles.gAcc} onClick={() => { setIdPart(''); go({ kind: 'email' }); }}>
                    <span className={styles.gAv} aria-hidden="true">
                      ◯
                    </span>
                    <span className={styles.gText}>
                      <b>다른 계정 사용</b>
                    </span>
                  </button>
                </li>
              </ul>
            </>
          )}
          {view.kind === 'email' && (
            <form
              className={styles.gForm}
              noValidate
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                const id = idPart.trim().toLowerCase();
                if (!/^[a-z0-9.]{1,64}$/.test(id)) return setError('@ 앞부분만 영문·숫자·마침표로 적어 주세요. 예: new.creator');
                go({ kind: 'pw', email: id + GMAIL, back: 'email' });
              }}
            >
              <h2 className={styles.gTitle} id={titleId}>
                로그인
              </h2>
              <p className={styles.gTo}>CREW(으)로 이동</p>
              <label className={styles.gLabel} htmlFor="g-email">
                이메일
              </label>
              <div className={styles.gMail}>
                <input
                  id="g-email"
                  value={idPart}
                  autoComplete="off"
                  placeholder="예: new.creator"
                  aria-invalid={!!error || undefined}
                  aria-describedby={error ? 'g-email-err' : undefined}
                  onChange={(e) => {
                    setIdPart(e.target.value.replace(/@.*$/, ''));
                    setError(null);
                  }}
                />
                <span aria-hidden="true">{GMAIL}</span>
              </div>
              {error && (
                <p className={styles.gErr} id="g-email-err">
                  {error}
                </p>
              )}
              <div className={styles.gRow}>
                <button type="button" className={styles.gLink} onClick={() => go({ kind: 'list' })}>
                  뒤로
                </button>
                <button type="submit" className={styles.gNext}>
                  다음
                </button>
              </div>
            </form>
          )}
          {view.kind === 'pw' && (
            <form
              className={styles.gForm}
              noValidate
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                if (!pw) return setError('비밀번호를 입력하세요');
                setPw('');
                pick(view.email);
              }}
            >
              <h2 className={styles.gTitle} id={titleId}>
                환영합니다
              </h2>
              <p className={styles.gWho}>
                <span className={styles.gAvSm} aria-hidden="true">
                  {(view.name ?? view.email).slice(0, 1).toUpperCase()}
                </span>
                {view.email}
              </p>
              <label className={styles.gLabel} htmlFor="g-pw">
                비밀번호 입력
              </label>
              <input
                id="g-pw"
                className={styles.gPw}
                type={showPw ? 'text' : 'password'}
                value={pw}
                autoComplete="off"
                aria-invalid={!!error || undefined}
                aria-describedby={error ? 'g-pw-err' : 'g-pw-help'}
                onChange={(e) => {
                  setPw(e.target.value);
                  setError(null);
                }}
              />
              <label className={styles.gCheck}>
                <input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} /> 비밀번호 표시
              </label>
              {error && (
                <p className={styles.gErr} id="g-pw-err">
                  {error}
                </p>
              )}
              <p className={styles.gDemo} id="g-pw-help">
                <span className={styles.demoChip}>시연용</span> 아무 글자나 넣으면 넘어가요. 입력값은 어디에도 저장하지 않아요.
              </p>
              <div className={styles.gRow}>
                <button type="button" className={styles.gLink} onClick={() => go({ kind: view.back })}>
                  뒤로
                </button>
                <button type="submit" className={styles.gNext}>
                  다음
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

const CONSENTS: { key: keyof Pick<SignupInput, 'age14' | 'terms' | 'privacy' | 'submissionUse'>; label: string; sub?: string; doc?: boolean }[] = [
  { key: 'age14', label: '만 14세 이상이에요' },
  { key: 'terms', label: '이용약관 동의', doc: true },
  { key: 'privacy', label: '개인정보 수집·이용 동의', sub: '이름 · 구글 이메일 · 휴대폰 · 활동 기록', doc: true },
  { key: 'submissionUse', label: '제출물 활용 동의', sub: '우수 사례 페이지 · SNS · 홍보물에 내 결과물 소개', doc: true },
];

/** 가입 마무리 (처음 한 번): 이름 · 휴대폰 · 필수 동의 4개(제출물 활용 동의 포함, 2026-12-02 결정) */
function SignupFinish({ email, crewName, onBack }: { email: string; crewName?: string; onBack: () => void }) {
  const { execute, busy, login } = useStore();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [agree, setAgree] = useState({ age14: false, terms: false, privacy: false, submissionUse: false });
  const [doc, setDoc] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const all = Object.values(agree).every(Boolean);
  useDirty('signup-finish', name !== '' || phone !== '' || Object.values(agree).some(Boolean), '적던 가입 정보는 저장되지 않아요.');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const out = await execute(
      (d) => completeSignup(d, { email, name, phone, ...agree }, new Date().toISOString()),
      (u) => (isActiveAccount(u) ? `가입했어요. ${crewName ?? ''} 크루로 바로 들어가요.` : '가입했어요. 운영팀 승인을 기다려요.'),
    );
    if (out.status === 'invalid') setErrors(out.errors);
    if (out.status === 'saved') login(out.value.id, out.value.role);
  };
  return (
    <div className={styles.loginWrap}>
      <form className={styles.loginCard} onSubmit={submit} noValidate aria-labelledby="signup-title">
        <div className={styles.loginHead}>
          <h1 className={styles.pageTitle} id="signup-title">
            가입 절차 진행
          </h1>
        </div>
        {errors[FORM_ERROR] && <ErrorBand>{errors[FORM_ERROR]}</ErrorBand>}
        <Field label="구글 계정">{(p) => <input {...p} value={email} readOnly />}</Field>
        <Field label="이름" help="크루에 보이는 이름이에요." error={errors.name}>
          {(p) => <input {...p} value={name} maxLength={30} autoComplete="name" onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="휴대폰 번호" help="운영팀이 급한 일로 연락할 때만 써요. 운영팀만 볼 수 있어요." error={errors.phone}>
          {(p) => <input {...p} value={phone} inputMode="tel" autoComplete="tel" placeholder="010-0000-0000" onChange={(e) => setPhone(e.target.value)} />}
        </Field>
        <fieldset className={styles.consents} aria-describedby={errors.consents ? 'consent-error' : undefined}>
          <legend className={choiceStyles.label}>약관 동의</legend>
          <label className={styles.consentAll}>
            <input type="checkbox" checked={all} onChange={(e) => setAgree({ age14: e.target.checked, terms: e.target.checked, privacy: e.target.checked, submissionUse: e.target.checked })} />
            <b>전체 동의</b>
          </label>
          {CONSENTS.map((c) => (
            <div key={c.key} className={styles.consentRow}>
              <label className={styles.consentLabel}>
                <input type="checkbox" checked={agree[c.key]} onChange={(e) => setAgree((a) => ({ ...a, [c.key]: e.target.checked }))} />
                <span>
                  <span className={styles.req}>필수</span>
                  {c.label}
                  {c.sub && <span className={styles.consentSub}>{c.sub}</span>}
                </span>
              </label>
              {c.doc && (
                <button type="button" className={styles.docBtn} aria-expanded={doc === c.key} onClick={() => setDoc(doc === c.key ? null : c.key)}>
                  보기
                </button>
              )}
              {doc === c.key && <p className={styles.docNote}>실제 문서는 운영 전에 넣어요(시연용).</p>}
            </div>
          ))}
          {errors.consents && (
            <p className={choiceStyles.error} id="consent-error">
              <span className={choiceStyles.errorMark} aria-hidden="true">
                !
              </span>
              {errors.consents}
            </p>
          )}
        </fieldset>
        <div className={styles.loginActions}>
          <Button onClick={onBack} disabled={busy}>
            돌아가기
          </Button>
          <Button type="submit" variant="action" busy={busy}>
            가입 완료
          </Button>
        </div>
      </form>
    </div>
  );
}

/** 거절된 계정 (2026-12-02 결정: 안내만, 계정은 지우지 않음) */
function Rejected({ onBack }: { onBack: () => void }) {
  return (
    <div className={styles.loginWrap}>
      <div className={`${styles.loginCard} ${styles.centerCard}`} role="region" aria-labelledby="rejected-title">
        <h1 className={styles.pageTitle} id="rejected-title">
          이용할 수 없는 계정이에요
        </h1>
        <p className={styles.lead2}>다른 구글 계정으로 로그인하거나 운영팀에 문의해 주세요.</p>
        <div>
          <Button onClick={onBack}>다른 계정으로 로그인</Button>
        </div>
      </div>
    </div>
  );
}

/** 시연용 빠른 로그인 (접힘): 지금까지의 역할 → 시연 계정 고르기. 가입·승인된 계정만 */
function QuickLogin({ route }: { route: Extract<Route, { screen: 'login' }> }) {
  const { data, login, navigate, clearPending } = useStore();
  const [role, setRole] = useState<Role>('member');
  const [accountId, setAccountId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const selectRef = useRef<HTMLSelectElement>(null);
  // 2026-12-08 사용자 확정: 빠른 로그인은 활동 중인 모든 시연 계정
  const accounts = data.users.filter((u) => u.role === role && accountStatus(u) === 'active');
  const selected = accounts.find((u) => u.id === accountId) ?? null;

  useEffect(() => {
    setError(null);
  }, [role, accountId]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const out = login(accountId, role);
    if (!out.ok) {
      setError(out.error);
      selectRef.current?.focus();
    }
  };

  const cancel = async () => {
    clearPending();
    await navigate(route.from ?? HOME);
  };

  return (
    <details className={styles.quick}>
      <summary className={styles.quickSummary}>
        <span>
          <span className={styles.demoChip}>시연용</span> 빠른 로그인
        </span>
      </summary>
      <form className={styles.quickBody} onSubmit={submit} noValidate aria-label="시연용 빠른 로그인">
        <p className={styles.small}>구글 창 없이 시연 계정으로 바로 들어가요. 실제 서비스에는 없어요.</p>
        <fieldset className={styles.roleGroup}>
          <legend className={choiceStyles.label}>역할</legend>
          <div className={styles.roles}>
            {ROLES.map((r) => (
              <label key={r.role} className={styles.roleOption}>
                <input
                  type="radio"
                  name="demo-role"
                  value={r.role}
                  checked={role === r.role}
                  onChange={() => {
                    setRole(r.role);
                    setAccountId('');
                  }}
                />
                <span className={styles.roleText}>
                  <span className={styles.roleName}>{ROLE_LABEL[r.role]}</span>
                  <span className={styles.roleDesc}>{r.desc}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className={choiceStyles.field}>
          <label className={choiceStyles.label} htmlFor="demo-account">
            시연 계정
          </label>
          <select
            ref={selectRef}
            id="demo-account"
            className={`${choiceStyles.input} ${error ? choiceStyles.invalid : ''}`}
            value={accountId}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'demo-account-error' : 'demo-account-summary'}
            onChange={(e) => setAccountId(e.target.value)}
          >
            <option value="">{ROLE_LABEL[role]} 계정을 골라 주세요</option>
            {accounts.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.role === 'admin' ? '관리자' : (getCrew(data, u.crewId)?.name ?? '소속 없음')})
              </option>
            ))}
          </select>
          {error && (
            <p className={choiceStyles.error} id="demo-account-error">
              <span className={choiceStyles.errorMark} aria-hidden="true">
                !
              </span>
              {error}
            </p>
          )}
          <p className={choiceStyles.help} id="demo-account-summary">
            {selected ? `${selected.name} · ${ROLE_LABEL[selected.role]} · ${accountSummary(data, selected)}` : '역할과 소속은 계정에 미리 정해져 있어요.'}
          </p>
        </div>
        <div className={styles.loginActions}>
          <Button onClick={() => void cancel()}>취소</Button>
          <Button type="submit">시연 로그인</Button>
        </div>
      </form>
    </details>
  );
}

