import { useState } from 'react';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { ErrorBand, Field } from '../../components/Field/Field';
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
import { getCrew } from '../../domain/queries';
import { formatList } from '../../domain/time';
import { ROLE_LABEL, type ID, type User } from '../../domain/types';
import { useDirty, useStore } from '../../state/AppStore';
import { pageStyles as ps } from '../common/Page';
import styles from './Overview.module.css';

type RoleChoice = 'member' | 'leader';

/**
 * 운영 관리 › 크루 관리 (2026-12-08 견본 15).
 * 승인 대기(크루·역할 골라 승인/거절) · 미리 등록(구글 이메일) · 등록 목록.
 * 담당 크루로만 승인·등록한다. 크루장 바꾸기·활동 종료 처리는 다음 단계.
 */
export function AccountsPanel({ presetCrewId }: { presetCrewId?: ID }) {
  const { data, user } = useStore();
  const pending = pendingSignups(data);
  const crews = user.managedCrewIds.map((id) => getCrew(data, id)).filter((c) => !!c);
  return (
    <div className={ps.screen}>
      <section className={ps.group} aria-labelledby="acc-pending-title">
        <h2 className={ps.sectionTitle} id="acc-pending-title">
          승인 대기 <span className="num">{pending.length}</span>명
        </h2>
        <p className={ps.muted}>구글로 가입했지만 아직 크루가 없는 사람이에요. 크루와 역할을 고르고 승인하세요. (처음 보이는 이름·이메일은 시연용 예시예요)</p>
        {pending.length === 0 ? (
          <div className={ps.panel}>
            <EmptyState title="승인을 기다리는 가입이 없어요" />
          </div>
        ) : (
          <ul className={styles.accList} aria-label="승인 대기">
            {pending.map((u) => (
              <PendingRow key={u.id} target={u} crews={crews.map((c) => ({ id: c.id, name: c.name }))} />
            ))}
          </ul>
        )}
      </section>

      <RegisterForm key={presetCrewId ?? ''} presetCrewId={presetCrewId} crews={crews.map((c) => ({ id: c.id, name: c.name }))} />

      <RegistrationList />
    </div>
  );
}

function PendingRow({ target, crews }: { target: User; crews: { id: ID; name: string }[] }) {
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
              (u) => `${u.name}님을 ${getCrewName(u)} ${ROLE_LABEL[role]}으로 승인했어요.`,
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
            const go = await confirm({
              title: `${target.name}님의 가입을 거절할까요?`,
              body: "거절하면 그 계정은 '이용할 수 없는 계정' 안내만 봐요.",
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

  function getCrewName(u: User) {
    return crews.find((c) => c.id === u.crewId)?.name ?? '';
  }
}

function RegisterForm({ presetCrewId, crews }: { presetCrewId?: ID; crews: { id: ID; name: string }[] }) {
  const { user, execute, busy } = useStore();
  const [emails, setEmails] = useState('');
  const [crewId, setCrewId] = useState<ID | ''>(presetCrewId ?? crews[0]?.id ?? '');
  const [role, setRole] = useState<RoleChoice>('member');
  const [errors, setErrors] = useState<FieldErrors>({});
  useDirty('account-register', emails.trim() !== '', '적던 이메일은 등록되지 않아요.');
  return (
    <section className={ps.group} aria-labelledby="acc-register-title">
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

const STATUS_LABEL: Record<AccountRow['status'], string> = { joined: '가입 완료', waiting: '가입 대기', rejected: '거절' };

function RegistrationList() {
  const { data, user, execute, busy, confirm } = useStore();
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rows = accountRows(data, user);
  return (
    <section className={ps.group} aria-labelledby="acc-list-title">
      <h2 className={ps.sectionTitle} id="acc-list-title">
        등록 목록
      </h2>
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
              {rows.map((r) => (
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
      <p className={ps.muted}>‘안내 문구 복사’로 복사한 글을 운영팀이 카톡·메일로 직접 보내요. 시연판은 실제로 보내지 않아요.</p>
    </section>
  );
}
