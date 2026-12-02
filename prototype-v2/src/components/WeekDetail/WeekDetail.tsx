import { useState } from 'react';
import { Button } from '../Button/Button';
import { ErrorBand, Field } from '../Field/Field';
import { FORM_ERROR, type FieldErrors } from '../../domain/commands';
import { hasWeekDetail, programOf, updateWeek, weekInfo, type WeekInput } from '../../domain/program';
import { getUser } from '../../domain/queries';
import { useDirty, useStore } from '../../state/AppStore';
import styles from './WeekDetail.module.css';

/**
 * 주차 내용 펼쳐보기 (사용자 확정 견본 2026-11-23): 목표 · 진행 방식 · 미션 기준 · 캠프장 한마디.
 * 쓴 항목만 보이고, 아무것도 없으면 캠프원에게는 줄 자체가 없다. 캠프장·담당 운영팀은 ‘내용 수정’으로 언제든 고친다.
 */
export function WeekDetail({ crewId, n, editable = false }: { crewId: string; n: number; editable?: boolean }) {
  const { data } = useStore();
  const [editing, setEditing] = useState(false);
  const program = programOf(data, crewId);
  if (!program) return null;
  const info = weekInfo(program, n);
  const has = hasWeekDetail(info);
  if (!has && !editable) return null;
  return (
    <details className={styles.detail} open={editing || undefined}>
      <summary>{n}주차 내용 자세히 보기</summary>
      <div className={styles.body}>
        {editing ? (
          <WeekEditForm crewId={crewId} n={n} onClose={() => setEditing(false)} />
        ) : (
          <>
            {has ? (
              <dl className={styles.dl}>
                {info.goal && (
                  <div>
                    <dt>이번 주 목표</dt>
                    <dd>{info.goal}</dd>
                  </div>
                )}
                {info.how && (
                  <div>
                    <dt>진행 방식</dt>
                    <dd>{info.how}</dd>
                  </div>
                )}
                {info.criteria && info.criteria.length > 0 && (
                  <div>
                    <dt>미션 기준</dt>
                    <dd>
                      <ul>
                        {info.criteria.map((c) => (
                          <li key={c}>{c}</li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                )}
                {info.note && (
                  <div>
                    <dt>캠프장 한마디</dt>
                    <dd>{info.note}</dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className={styles.empty}>아직 쓴 내용이 없어요. 쓰면 캠프원 화면의 이 칸에 보여요.</p>
            )}
            {editable && (
              <p className={styles.actions}>
                <Button size="sm" onClick={() => setEditing(true)}>
                  내용 수정
                </Button>
                <span>언제든 고칠 수 있어요. 비운 항목은 캠프원에게 보이지 않아요.</span>
              </p>
            )}
          </>
        )}
      </div>
    </details>
  );
}

function WeekEditForm({ crewId, n, onClose }: { crewId: string; n: number; onClose: () => void }) {
  const { data, user, execute, busy, setDirty } = useStore();
  const program = programOf(data, crewId)!;
  const info = weekInfo(program, n);
  const initial: WeekInput = { topic: info.topic, goal: info.goal ?? '', how: info.how ?? '', criteria: (info.criteria ?? []).join('\n'), note: info.note ?? '' };
  const [v, setV] = useState<WeekInput>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const key = `week-${crewId}-${n}`;
  useDirty(key, JSON.stringify(v) !== JSON.stringify(initial), '고치던 주차 내용은 사라져요.');
  const set = (patch: Partial<WeekInput>) => setV((x) => ({ ...x, ...patch }));

  async function save() {
    const out = await execute((d) => updateWeek(d, getUser(d, user.id), crewId, n, v), () => `${n}주차 내용을 고쳤어요.`);
    if (out.status === 'invalid') setErrors(out.errors);
    else if (out.status === 'saved') {
      setDirty(key, null);
      onClose();
    }
  }
  const cancel = () => {
    setDirty(key, null);
    onClose();
  };
  return (
    <form
      className={styles.form}
      noValidate
      aria-label={`${n}주차 내용 수정`}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {errors[FORM_ERROR] && <ErrorBand>{errors[FORM_ERROR]}</ErrorBand>}
      <Field label="주제" error={errors.topic}>
        {(p) => <input {...p} value={v.topic} maxLength={40} onChange={(e) => set({ topic: e.target.value })} />}
      </Field>
      <Field label="이번 주 목표" optional error={errors.goal} multiline>
        {(p) => <textarea {...p} rows={2} value={v.goal} onChange={(e) => set({ goal: e.target.value })} />}
      </Field>
      <Field label="진행 방식" optional error={errors.how} multiline>
        {(p) => <textarea {...p} rows={2} value={v.how} onChange={(e) => set({ how: e.target.value })} />}
      </Field>
      <Field label="미션 기준" optional error={errors.criteria} multiline help="한 줄에 하나씩 써 주세요.">
        {(p) => <textarea {...p} rows={3} value={v.criteria} onChange={(e) => set({ criteria: e.target.value })} />}
      </Field>
      <Field label="캠프장 한마디" optional error={errors.note} multiline>
        {(p) => <textarea {...p} rows={2} value={v.note} onChange={(e) => set({ note: e.target.value })} />}
      </Field>
      <div className={styles.buttons}>
        <Button type="submit" variant="action" busy={busy}>
          저장
        </Button>
        <Button onClick={cancel} disabled={busy}>
          취소
        </Button>
      </div>
    </form>
  );
}
