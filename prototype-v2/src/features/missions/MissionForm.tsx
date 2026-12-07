import { kstWeekStart } from '../../domain/program';
import { formatList, parseKstLocal, toKstLocal } from '../../domain/time';
import { useState } from 'react';
import { Button } from '../../components/Button/Button';
import { choiceStyles, ErrorBand, Field, FieldGroup } from '../../components/Field/Field';
import { SAVE_FAILED } from '../../components/FeedbackComposer/FeedbackComposer';
import { createMission, FORM_ERROR, validateMission, type CreateMissionInput, type FieldErrors } from '../../domain/commands';
import { crewMembers } from '../../domain/queries';
import { useDirty, useStore } from '../../state/AppStore';
import { pageStyles as ps } from '../common/Page';

const EMPTY: CreateMissionInput = { title: '', criteria: '', format: '', dueLocal: '', targetIds: [] };
const DIRTY_KEY = 'mission-form';

/** SC-01 미션 등록 폼 (F-02) */
export function MissionForm({ onCancel, crewName }: { onCancel: () => void; crewName?: string }) {
  const { data, user, execute, busy, navigate, setDirty, confirm } = useStore();
  const members = crewMembers(data, user.crewId);
  const [values, setValues] = useState<CreateMissionInput>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveFailed, setSaveFailed] = useState(false);
  const [startTouched, setStartTouched] = useState(false);

  const dirty =
    values.title !== '' || values.criteria !== '' || values.format !== '' || values.dueLocal !== '' || values.targetIds.length > 0;
  useDirty(DIRTY_KEY, dirty, '작성 중인 미션 내용은 사라져요.');

  function update(patch: Partial<CreateMissionInput>) {
    const next = { ...values, ...patch };
    setValues(next);
    if (Object.keys(errors).length) {
      const fresh = validateMission(data, user, next, new Date().toISOString());
      setErrors((prev) => {
        const out: FieldErrors = {};
        for (const k of Object.keys(prev)) if (fresh[k]) out[k] = fresh[k];
        return out;
      });
    }
  }

  async function save() {
    setSaveFailed(false);
    const out = await execute(
      (d) => createMission(d, user.id, values, new Date().toISOString()),
      (m) => (m.startsAt && m.startsAt > new Date().toISOString() ? `미션을 등록했어요. ${formatList(m.startsAt)}에 대상자 ${m.targetIds.length}명에게 열려요.` : `미션을 등록했어요. 대상자 ${m.targetIds.length}명에게 보여요.`),
    );
    if (out.status === 'invalid') {
      setErrors(out.errors);
      const first = Object.keys(out.errors)[0];
      document.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus();
    } else if (out.status === 'save_failed') {
      setSaveFailed(true);
    } else if (out.status === 'saved') {
      setDirty(DIRTY_KEY, null);
      // 등록 완료 → 해당 미션 퀵 리뷰 P-05 (v0.4 P-03·W-01). 퀵 리뷰에서 미션 상세로 돌아갈 수 있다
      // 2026-11-23: 시작 전 미션은 아직 제출이 없으니 미션 상세로 (거기서 '미션 수정')
      const later = out.value.startsAt && out.value.startsAt > new Date().toISOString();
      await navigate(later ? { screen: 'mission', missionId: out.value.id } : { screen: 'review', missionId: out.value.id });
    }
  }

  async function cancel() {
    if (dirty) {
      const go = await confirm({
        title: '저장하지 않고 닫을까요?',
        body: '작성 중인 미션 내용은 사라져요.',
        stayLabel: '계속 작성',
        goLabel: '닫기',
      });
      if (!go) return;
      setDirty(DIRTY_KEY, null);
    }
    onCancel();
  }

  const allSelected = members.length > 0 && members.every((m) => values.targetIds.includes(m.id));

  return (
    <form
      className={ps.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h1 className={ps.detailTitle}>미션 등록</h1>
      {crewName && (
        <p className={ps.note}>
          크루: <strong>{crewName}</strong> (고정)
        </p>
      )}
      <Field label="제목" error={errors.title}>
        {(p) => (
          <input {...p} data-field="title" value={values.title} onChange={(e) => update({ title: e.target.value })} />
        )}
      </Field>
      <Field label="목표·제출 기준" error={errors.criteria} multiline help="크루원이 제출 전에 확인할 목표와 기준을 적어 주세요.">
        {(p) => (
          <textarea
            {...p}
            data-field="criteria"
            rows={5}
            value={values.criteria}
            onChange={(e) => update({ criteria: e.target.value })}
          />
        )}
      </Field>
      <FieldGroup legend="제출 형식" error={errors.format} help={
          <>
            영상 공유 링크: 만든 영상의 링크로 제출해요.
            <br />
            텍스트: 링크 외에 다른 형태로 제출하는 미션이에요(기획안·대본·아이디어 글 등).
            <br />
            두 형식 모두 파일을 함께 올릴 수 있어요.
          </>
        }
      >
        {() => (
          <div className={choiceStyles.choicesRow}>
            {(
              [
                ['link', '영상 공유 링크'],
                ['text', '텍스트'],
              ] as const
            ).map(([v, label], i) => (
              <label key={v} className={choiceStyles.choice}>
                <input
                  type="radio"
                  name="format"
                  value={v}
                  data-field={i === 0 ? 'format' : undefined}
                  checked={values.format === v}
                  onChange={() => update({ format: v })}
                />
                {label}
              </label>
            ))}
          </div>
        )}
      </FieldGroup>
      <Field label="마감 일시" error={errors.dueAt} help="한국 시간 기준이에요. 지금보다 뒤의 일시를 고르세요.">
        {(p) => (
          <input
            {...p}
            data-field="dueAt"
            type="datetime-local"
            value={values.dueLocal}
            onChange={(e) => {
              const dueLocal = e.target.value;
              // 시작일을 아직 안 골랐으면 그 주차 월요일 0시(지금보다 뒤일 때만)로 채운다
              const due = parseKstLocal(dueLocal);
              const weekStart = due ? kstWeekStart(due) : null;
              const autoStart = !startTouched && weekStart && weekStart > new Date().toISOString() ? toKstLocal(weekStart) : startTouched ? values.startLocal : '';
              update({ dueLocal, startLocal: autoStart ?? '' });
            }}
          />
        )}
      </Field>
      <Field
        label="시작일"
        optional
        error={errors.startsAt}
        help="이때부터 크루원에게 보이고 제출을 받아요. 시작 전까지만 내용을 고칠 수 있어요(시작 뒤에는 마감 연장만). 비우면 바로 시작해요."
      >
        {(p) => (
          <input
            {...p}
            data-field="startsAt"
            type="datetime-local"
            value={values.startLocal ?? ''}
            onChange={(e) => {
              setStartTouched(true);
              update({ startLocal: e.target.value });
            }}
          />
        )}
      </Field>
      <FieldGroup legend="대상자" error={errors.targetIds}>
        {() => (
          <div className={choiceStyles.choices}>
            <label className={choiceStyles.choice}>
              <input
                type="checkbox"
                data-field="targetIds"
                checked={allSelected}
                onChange={() => update({ targetIds: allSelected ? [] : members.map((m) => m.id) })}
              />
              전체 선택
            </label>
            {members.map((m) => (
              <label key={m.id} className={choiceStyles.choice}>
                <input
                  type="checkbox"
                  checked={values.targetIds.includes(m.id)}
                  onChange={(e) =>
                    update({
                      targetIds: e.target.checked
                        ? [...values.targetIds, m.id]
                        : values.targetIds.filter((id) => id !== m.id),
                    })
                  }
                />
                {m.name}
              </label>
            ))}
          </div>
        )}
      </FieldGroup>

      <p className={ps.note}>등록 뒤에도 미션 상세의 ‘미션 수정’에서 제목·기준·마감을 고치고 대상자를 더할 수 있어요. 고치면 대상자에게 알려요.</p>
      {errors[FORM_ERROR] && <ErrorBand>{errors[FORM_ERROR]}</ErrorBand>}
      {saveFailed && <ErrorBand>{SAVE_FAILED}</ErrorBand>}
      <div className={ps.actions}>
        <Button type="submit" variant="action" busy={busy}>
          등록하기
        </Button>
        <Button onClick={() => void cancel()} disabled={busy}>
          취소
        </Button>
      </div>
    </form>
  );
}
