import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button/Button';
import { ErrorBand, Field } from '../../components/Field/Field';
import { addCalendarEvent, calendarItems, updateCalendarEvent, calendarVisibilitiesFor, VISIBILITY_LABEL, type CalendarItem } from '../../domain/calendar';
import { FORM_ERROR } from '../../domain/commands';
import { SAVE_FAILED } from '../../components/FeedbackComposer/FeedbackComposer';
import { todayKst } from '../../domain/time';
import type { CalendarVisibility, ID, User } from '../../domain/types';
import { useStore } from '../../state/AppStore';
import styles from './CrewCalendar.module.css';

const DOW = ['월', '화', '수', '목', '금', '토', '일'];
const KIND_LABEL: Record<CalendarItem['kind'], string> = { crew: '전체 공개', due: '미션 마감', private: '나만 보기', admin: '관리자만' };
const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const dowOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return DOW[(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7];
};

/**
 * 크루장 홈 '크루 일정' (견본 20, 2026-12-18 승인). 월요일부터 시작하는 한 달 달력.
 * 날짜를 누르면 그날 일정이 아래에 나온다. 미션 마감은 미션에서 자동으로 들어온다.
 * 견본 21(2026-12-23 승인): editable이면 내가 쓴 일정을 눌러 바로 고친다(크루방 큰 달력 창에서만).
 * initialDay를 주면 그 날짜를 골라 연다.
 */
export function CrewCalendar({ user, crewId, editable, initialDay }: { user: User; crewId: ID; editable?: boolean; initialDay?: string }) {
  const { data, execute, navigate } = useStore();
  const [now] = useState(() => new Date().toISOString());
  const today = todayKst(now);
  const [ty, tm] = today.split('-').map(Number);
  const start = initialDay ?? today;
  const [sy, sm0] = start.split('-').map(Number);
  const [view, setView] = useState({ y: sy || ty, m: sm0 || tm });
  const [selected, setSelected] = useState(start);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const items = calendarItems(data, user, crewId, now);
  const canAdd = calendarVisibilitiesFor(user, crewId).length > 0;

  const first = new Date(Date.UTC(view.y, view.m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(view.y, view.m, 0)).getUTCDate();
  const cells = Math.ceil((lead + days) / 7) * 7;
  const grid = Array.from({ length: cells }, (_, i) => {
    const dt = new Date(Date.UTC(view.y, view.m - 1, 1 - lead + i));
    return { key: dayKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()), d: dt.getUTCDate(), out: dt.getUTCMonth() + 1 !== view.m };
  });
  const byDay = new Map<string, CalendarItem[]>();
  for (const it of items) byDay.set(it.day, [...(byDay.get(it.day) ?? []), it]);
  const move = (delta: number) => setView((v) => ({ y: v.m + delta > 12 ? v.y + 1 : v.m + delta < 1 ? v.y - 1 : v.y, m: ((v.m - 1 + delta + 12) % 12) + 1 }));
  const selItems = byDay.get(selected) ?? [];
  const [, sm, sd] = selected.split('-').map(Number);
  const kinds: CalendarItem['kind'][] = user.role === 'admin' ? ['crew', 'due', 'admin', 'private'] : ['crew', 'due', 'private'];

  return (
    <section aria-labelledby="cal-title" className={styles.cal}>
      <div className={styles.head}>
        <h2 className={styles.title} id="cal-title">
          크루 일정
        </h2>
        <div className={styles.tools}>
          <button type="button" className={styles.nav} onClick={() => move(-1)} aria-label="이전 달">
            ‹
          </button>
          <span className={styles.month} aria-live="polite">
            {view.y}년 {view.m}월
          </span>
          <button type="button" className={styles.nav} onClick={() => move(1)} aria-label="다음 달">
            ›
          </button>
          {canAdd && (
            <Button size="sm" variant="strong" onClick={() => setAdding(true)}>
              + 일정 추가
            </Button>
          )}
        </div>
      </div>
      <ul className={styles.legend} aria-label="일정 종류">
        {kinds.map((k) => (
          <li key={k} className={styles.chip} data-kind={k}>
            {KIND_LABEL[k]}
          </li>
        ))}
        {user.role !== 'admin' && <li className={styles.legendNote}>관리자만 보는 일정은 보이지 않아요</li>}
      </ul>
      <div className={styles.grid} role="grid" aria-label={`${view.y}년 ${view.m}월 달력`}>
        <div role="row" className={styles.row}>
          {DOW.map((d) => (
            <span key={d} role="columnheader" className={styles.dow}>
              {d}
            </span>
          ))}
        </div>
        {Array.from({ length: cells / 7 }, (_, r) => (
          <div role="row" className={styles.row} key={r}>
            {grid.slice(r * 7, r * 7 + 7).map((c) => {
              const list = byDay.get(c.key) ?? [];
              const [, cm] = c.key.split('-').map(Number);
              return (
                <span role="gridcell" key={c.key} className={styles.cellWrap}>
                  <button
                    type="button"
                    className={styles.cell}
                    data-out={c.out || undefined}
                    data-selected={c.key === selected || undefined}
                    aria-pressed={c.key === selected}
                    aria-label={`${cm}월 ${c.d}일${c.key === today ? ' 오늘' : ''}${list.length ? `, 일정 ${list.length}건` : ''}`}
                    onClick={() => setSelected(c.key)}
                  >
                    <span className={styles.num} data-today={c.key === today || undefined}>
                      {c.d}
                    </span>
                    {list.length > 0 && (
                      <span className={styles.dots} aria-hidden="true">
                        {list.slice(0, 3).map((it) => (
                          <i key={it.id} data-kind={it.kind} />
                        ))}
                      </span>
                    )}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <div className={styles.day} aria-live="polite">
        <h3 className={styles.dayTitle}>
          {sm}월 {sd}일({dowOf(selected)})
        </h3>
        {selItems.length === 0 ? (
          <p className={styles.empty}>이날은 일정이 없어요.</p>
        ) : (
          <ul className={styles.events} aria-label={`${sm}월 ${sd}일 일정`}>
            {selItems.map((it) => (
              <li key={it.id}>
                <span className={styles.chip} data-kind={it.kind}>
                  {KIND_LABEL[it.kind]}
                </span>
                {it.missionId ? (
                  <button type="button" className={styles.evLink} onClick={() => void navigate({ screen: 'mission', missionId: it.missionId! })}>
                    미션 마감 · {it.title}
                  </button>
                ) : editable && it.editable ? (
                  /* 견본 21 10차: 내가 쓴 일정을 누르면 바로 편집 창 */
                  <button type="button" className={styles.evPick} aria-label={`${it.title} 편집`} onClick={() => setEditing(it.id)}>
                    {it.title}
                    <span className={styles.evEdit} aria-hidden="true">
                      편집
                    </span>
                  </button>
                ) : (
                  <b className={styles.evTitle}>{it.title}</b>
                )}
                <span className={styles.muted}>{it.time ?? '시간 없음'}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {editing && (() => {
        const ev = (data.calendarEvents ?? []).find((e) => e.id === editing);
        if (!ev) return null;
        return (
          <AddEventDialog
            user={user}
            crewId={crewId}
            defaultDay={ev.day}
            initial={{ title: ev.title, day: ev.day, time: ev.time ?? '', visibility: ev.visibility }}
            onClose={() => setEditing(null)}
            onSave={async (input) => {
              const out = await execute((d) => updateCalendarEvent(d, user.id, { id: ev.id, ...input }, new Date().toISOString()), (e) => `'${e.title}' 일정을 고쳤어요.`);
              if (out.status === 'saved') {
                setEditing(null);
                setSelected(input.day);
                const [y, m] = input.day.split('-').map(Number);
                setView({ y, m });
                return {};
              }
              if (out.status === 'invalid') return out.errors;
              return out.status === 'save_failed' ? { [FORM_ERROR]: SAVE_FAILED } : {};
            }}
          />
        );
      })()}
      {adding && (
        <AddEventDialog
          user={user}
          crewId={crewId}
          defaultDay={selected}
          onClose={() => setAdding(false)}
          onSave={async (input) => {
            const out = await execute((d) => addCalendarEvent(d, user.id, { crewId, ...input }, new Date().toISOString()), (e) => `'${e.title}' 일정을 저장했어요 (${VISIBILITY_LABEL[e.visibility]}).`);
            if (out.status === 'saved') {
              setAdding(false);
              setSelected(input.day);
              const [y, m] = input.day.split('-').map(Number);
              setView({ y, m });
              return {};
            }
            if (out.status === 'invalid') return out.errors;
            return out.status === 'save_failed' ? { [FORM_ERROR]: SAVE_FAILED } : {};
          }}
        />
      )}
    </section>
  );
}

type Input = { title: string; day: string; time: string; visibility: CalendarVisibility };

function AddEventDialog({ user, crewId, defaultDay, onClose, onSave, initial }: { user: User; crewId: ID; defaultDay: string; initial?: Input; onClose: () => void; onSave: (input: Input) => Promise<Record<string, string>> }) {
  const { busy } = useStore();
  const options = calendarVisibilitiesFor(user, crewId);
  const [input, setInput] = useState<Input>(initial ?? { title: '', day: defaultDay, time: '', visibility: 'crew' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const boxRef = useRef<HTMLDivElement>(null);
  const returnTo = useRef<Element | null>(null);
  useEffect(() => {
    returnTo.current = document.activeElement;
    boxRef.current?.querySelector<HTMLInputElement>('input')?.focus();
    return () => {
      const el = returnTo.current;
      if (el instanceof HTMLElement && document.contains(el)) el.focus();
    };
  }, []);
  const hint: Record<CalendarVisibility, string> = { crew: '크루장·크루원·담당 관리자 모두 봐요', admin: '담당 관리자끼리만 봐요', private: '나만 봐요' };
  return (
    <div className={styles.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={boxRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cal-add-title"
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
      >
        <h2 id="cal-add-title" className={styles.dlgTitle}>
          {initial ? '일정 편집' : '일정 추가'}
        </h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setErrors(await onSave(input));
          }}
          noValidate
        >
          {errors[FORM_ERROR] && <ErrorBand>{errors[FORM_ERROR]}</ErrorBand>}
          <Field label="일정 이름" error={errors.title}>
            {(p) => <input {...p} value={input.title} maxLength={40} placeholder="예: 크루 정기 모임" onChange={(e) => setInput({ ...input, title: e.target.value })} />}
          </Field>
          <div className={styles.two}>
            <Field label="날짜" error={errors.day}>
              {(p) => <input {...p} type="date" value={input.day} onChange={(e) => setInput({ ...input, day: e.target.value })} />}
            </Field>
            <Field label="시간" optional error={errors.time}>
              {(p) => <input {...p} type="time" value={input.time} onChange={(e) => setInput({ ...input, time: e.target.value })} />}
            </Field>
          </div>
          <fieldset className={styles.vis}>
            <legend>공개 범위</legend>
            {options.map((v) => (
              <label key={v} className={styles.radio} data-on={input.visibility === v || undefined}>
                <input type="radio" name="cal-vis" value={v} checked={input.visibility === v} onChange={() => setInput({ ...input, visibility: v })} />
                <span>
                  <b>{VISIBILITY_LABEL[v]}</b>
                  <small>{hint[v]}</small>
                </span>
              </label>
            ))}
            {errors.visibility && <p className={styles.err}>{errors.visibility}</p>}
          </fieldset>
          <div className={styles.actions}>
            <Button type="button" onClick={onClose}>
              취소
            </Button>
            <Button type="submit" variant="strong" busy={busy}>
              {initial ? '수정 저장' : '일정 저장'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
