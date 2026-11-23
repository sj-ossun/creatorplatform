import { useRef, useState } from 'react';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { ErrorBand, Field } from '../../components/Field/Field';
import { FileList, FileTag } from '../../components/FileList/FileList';
import { FORM_ERROR, type FieldErrors } from '../../domain/commands';
import { ALLOWED_LABEL, checkFile, formatSize, MAX_MATERIAL_FILE_SIZE, sameFile, toSubmittedFile } from '../../domain/files';
import { addMaterial, canManageMaterials, getMaterial, MATERIAL_ERR, materialFiles, materialsOf, MAX_MATERIAL_FILES, removeMaterial, updateMaterial } from '../../domain/materials';
import { currentWeek, programOf, PROGRAM_WEEKS, weekInfo } from '../../domain/program';
import { getUser } from '../../domain/queries';
import { formatList } from '../../domain/time';
import type { Material, SubmittedFile } from '../../domain/types';
import { useDirty, useStore } from '../../state/AppStore';
import { PageHeader, pageStyles as ps } from '../common/Page';
import styles from './Library.module.css';

/**
 * 크루 자료실 (사용자 확정 견본 2026-11-23).
 *   목록: 제목 · 형식 · 크기 · 주차 · 올린 날·사람 → 누르면 자료 보기
 *   자료 보기: 설명 · 파일(PDF·이미지는 미리보기 자리) · 이전 판. 크루장·담당 운영팀은 수정 · 삭제
 *   올리기·수정: 제목 · 주차 · 설명 · 파일(최대 2개, 더 많으면 ZIP) 또는 링크. 파일이 바뀌면 새 판
 * 시연용: 파일은 이름·크기만 기록한다 (실제 파일·내려받기 없음).
 */
export function LibraryPage({ crewId, week, writing, materialId, editing }: { crewId: string; week?: number | 'common'; writing?: boolean; materialId?: string; editing?: boolean }) {
  const { data, user, navigate } = useStore();
  const manage = canManageMaterials(user, crewId);
  const program = programOf(data, crewId);
  const weekLabel = (n: number | null) => (n === null ? '공통' : `${n}주차${program ? ` · ${weekInfo(program, n).topic}` : ''}`);

  if (materialId) {
    const m = getMaterial(data, materialId);
    if (!m) return null;
    return editing && manage ? (
      <div className={ps.screen}>
        <PageHeader title="자료 수정" />
        <MaterialForm crewId={crewId} material={m} defaultWeek={m.week} onClose={() => void navigate({ screen: 'library', crewId, materialId })} />
      </div>
    ) : (
      <MaterialDetail material={m} manage={manage} weekLabel={weekLabel} />
    );
  }

  const list = materialsOf(data, crewId).filter((m) => (week === undefined ? true : week === 'common' ? m.week === null : m.week === week));
  return (
    <div className={ps.screen}>
      <PageHeader title="자료실" help="크루장과 담당 운영팀이 올린 자료예요. 우리 크루 구성원과 담당 운영팀만 볼 수 있어요.">
        {manage && !writing && (
          <Button variant="action" onClick={() => void navigate({ screen: 'library', crewId, week, writing: true })}>
            자료 올리기
          </Button>
        )}
      </PageHeader>
      <p className={ps.muted}>자료를 누르면 설명과 파일을 볼 수 있어요. 주차를 정한 자료는 크루방 ‘주차별 미션’의 그 주차 칸에도 보여요.</p>

      {writing && manage && program && (
        <MaterialForm crewId={crewId} defaultWeek={currentWeek(program, new Date().toISOString())} onClose={() => void navigate({ screen: 'library', crewId, week })} />
      )}

      <div className={styles.filter}>
        <label htmlFor="lib-week" className={styles.filterLabel}>
          주차
        </label>
        <select
          id="lib-week"
          className={ps.select}
          value={week === undefined ? 'all' : String(week)}
          onChange={(e) => {
            const v = e.target.value;
            void navigate({ screen: 'library', crewId, week: v === 'all' ? undefined : v === 'common' ? 'common' : Number(v) });
          }}
        >
          <option value="all">전체 주차</option>
          <option value="common">공통</option>
          {Array.from({ length: PROGRAM_WEEKS }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {weekLabel(n)}
            </option>
          ))}
        </select>
        <span className={ps.muted}>최근 올린 순 · {list.length}개</span>
      </div>

      <section className={styles.panel} aria-label="자료 목록">
        {list.length === 0 ? (
          <EmptyState title="아직 올린 자료가 없어요">{manage ? '‘자료 올리기’로 강의 자료나 양식을 올려 보세요.' : '크루장이 자료를 올리면 여기에 보여요.'}</EmptyState>
        ) : (
          <ul className={styles.list} aria-label="자료 목록">
            {list.map((m) => {
              const files = materialFiles(m);
              return (
                <li key={m.id}>
                  <button type="button" className={styles.row} onClick={() => void navigate({ screen: 'library', crewId, materialId: m.id })}>
                    <span className={styles.rowTitle}>
                      {m.title}
                      {m.previous?.length ? <FileTag strong>새 판</FileTag> : null}
                    </span>
                    <span className={styles.rowMeta}>
                      <b>{files.length ? files.map((f) => f.ext.toUpperCase()).join(' · ') : '링크'}</b>
                      {files.length ? ` · 파일 ${files.length}개 · ${formatSize(files.reduce((a, f) => a + f.size, 0))}` : ''} · {weekLabel(m.week)} · {formatList(m.createdAt)} · {getUser(data, m.authorId)?.name}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function MaterialDetail({ material: m, manage, weekLabel }: { material: Material; manage: boolean; weekLabel: (n: number | null) => string }) {
  const { data, user, navigate, execute, confirm } = useStore();
  const files = materialFiles(m);
  const [preview, setPreview] = useState<string | null>(null);
  async function remove() {
    const ok = await confirm({ title: `‘${m.title}’을 삭제할까요?`, body: '크루원 화면에서 바로 사라져요. 기록은 남아요.', stayLabel: '그대로 두기', goLabel: '삭제' });
    if (!ok) return;
    const out = await execute((d) => removeMaterial(d, user.id, m.id, new Date().toISOString()), () => '자료를 삭제했어요.');
    if (out.status === 'saved') await navigate({ screen: 'library', crewId: m.crewId });
  }
  const canPreview = (ext: string) => ['pdf', 'jpg', 'jpeg', 'png'].includes(ext);
  return (
    <div className={ps.screen}>
      <div className={styles.detailHead}>
        <div>
          <p className={ps.muted}>
            <button type="button" className={styles.crumb} onClick={() => void navigate({ screen: 'library', crewId: m.crewId })}>
              자료실
            </button>{' '}
            › {weekLabel(m.week)}
          </p>
          <h1 className={ps.title}>{m.title}</h1>
          <p className={ps.muted}>
            {weekLabel(m.week)} · {formatList(m.createdAt)} · {getUser(data, m.authorId)?.name}
            {m.previous?.length ? ` · ${m.previous.length + 1}번째 판` : ''}
            {m.updatedAt ? ` · ${formatList(m.updatedAt)} 정보 수정` : ''}
          </p>
        </div>
        {manage && (
          <div className={styles.headActions}>
            <Button onClick={() => void navigate({ screen: 'library', crewId: m.crewId, materialId: m.id, editing: true })}>수정</Button>
            <Button variant="quiet" onClick={() => void remove()}>
              삭제
            </Button>
          </div>
        )}
      </div>
      <section className={styles.panel} aria-label="자료 내용">
        {m.description ? <p className={styles.desc}>{m.description}</p> : <p className={ps.muted}>설명이 없어요.</p>}
        {files.length > 0 ? (
          <FileList
            label="자료 파일"
            rows={files.map((f) => ({
              key: `${f.name}-${f.size}`,
              file: f,
              action: canPreview(f.ext) ? (
                <Button size="sm" variant="quiet" onClick={() => setPreview(preview === f.name ? null : f.name)} aria-expanded={preview === f.name}>
                  {preview === f.name ? '미리보기 닫기' : '미리보기'}
                </Button>
              ) : undefined,
            }))}
          />
        ) : (
          m.url && (
            <p>
              <a className={styles.open} href={m.url} target="_blank" rel="noopener noreferrer">
                {m.url} ↗<span className="sr-only"> (새 창에서 열림)</span>
              </a>
            </p>
          )
        )}
        {preview && (
          <div className={styles.preview} role="note">
            <b>{preview}</b>
            <span>미리보기 자리예요. 실서비스에서는 화면 안에서 쪽을 넘겨 봐요. 시연용이라 파일 내용은 저장하지 않아 보이지 않아요.</span>
          </div>
        )}
        <p className={ps.muted}>시연용이라 파일은 이름과 크기만 기록하고 내려받기는 없어요.</p>
      </section>
      {m.previous && m.previous.length > 0 && (
        <section className={styles.panel} aria-labelledby="prev-title">
          <h2 className={ps.sectionTitle} id="prev-title">
            이전 판
          </h2>
          <ol className={styles.versions}>
            {[...m.previous].reverse().map((p, i) => {
              const pf = p.files ?? (p.file ? [p.file] : []);
              return (
                <li key={p.createdAt}>
                  {m.previous!.length - i}번째 판 · {formatList(p.createdAt)} · {getUser(data, p.authorId)?.name} · {pf.length ? pf.map((f) => `${f.name} (${formatSize(f.size)})`).join(', ') : p.url}
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}

/** 자료 올리기·수정 (파일 최대 2개, 더 많으면 ZIP). 수정에서는 파일마다 바꾸기·빼기, 자리가 있으면 더하기 */
function MaterialForm({ crewId, material, defaultWeek, onClose }: { crewId: string; material?: Material; defaultWeek: number | null; onClose: () => void }) {
  const { user, execute, busy, setDirty } = useStore();
  const editing = !!material;
  const original = material ? materialFiles(material) : [];
  const [title, setTitle] = useState(material?.title ?? '');
  const [description, setDescription] = useState(material?.description ?? '');
  const [week, setWeek] = useState<string>(defaultWeek === null ? 'common' : String(defaultWeek));
  const [mode, setMode] = useState<'file' | 'link'>(material && !original.length && material.url ? 'link' : 'file');
  const [files, setFiles] = useState<{ file: SubmittedFile; replaced?: SubmittedFile; checking: boolean }[]>(() => original.map((file) => ({ file, checking: false })));
  const [url, setUrl] = useState(material?.url ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [fileMsg, setFileMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const replaceIdx = useRef<number | null>(null);
  const dirtyKey = `library-form-${material?.id ?? crewId}`;
  useDirty(dirtyKey, title !== (material?.title ?? '') || description !== (material?.description ?? '') || files.length !== original.length || files.some((f, i) => !original[i] || !sameFile(f.file, original[i])) || url !== (material?.url ?? ''), '작성하던 자료 내용은 사라져요.');

  function pick(list: globalThis.FileList | null) {
    if (!list) return;
    let next = [...files];
    let msg: string | null = null;
    const at = replaceIdx.current;
    replaceIdx.current = null;
    for (const f of Array.from(list)) {
      const err = checkFile(f, MAX_MATERIAL_FILE_SIZE);
      if (err) {
        msg = `‘${f.name}’: ${err}`;
        continue;
      }
      const sf = toSubmittedFile(f);
      if (at !== null) {
        const old = next[at];
        next[at] = { file: sf, replaced: old.replaced ?? old.file, checking: true };
      } else {
        if (next.length >= MAX_MATERIAL_FILES) {
          msg = `‘${f.name}’은 올리지 않았어요. ${MATERIAL_ERR.tooMany}`;
          break;
        }
        next = [...next, { file: sf, checking: true }];
      }
      window.setTimeout(() => setFiles((cur) => cur.map((x) => (sameFile(x.file, sf) ? { ...x, checking: false } : x))), 700);
      if (!title.trim() && !editing) setTitle(f.name.replace(/\.[^.]+$/, ''));
      if (at !== null) break;
    }
    setFiles(next);
    setFileMsg(msg);
    if (inputRef.current) inputRef.current.value = '';
  }

  async function save() {
    if (files.some((f) => f.checking)) {
      setErrors({ source: '파일 안전 검사가 끝나면 저장할 수 있어요.' });
      return;
    }
    const input = { title, description, week: week === 'common' ? null : Number(week), ...(mode === 'file' ? { files: files.map((f) => f.file) } : { url }) };
    const now = new Date().toISOString();
    const out = material
      ? await execute((d) => updateMaterial(d, user.id, material.id, input, now), (m) => (m.previous && m.previous.length > (material.previous?.length ?? 0) ? '파일이 바뀌어 새 판으로 저장했어요.' : '자료를 수정했어요.'))
      : await execute((d) => addMaterial(d, user.id, { crewId, ...input }, now), () => '자료를 올렸어요.');
    if (out.status === 'invalid') setErrors(out.errors);
    else if (out.status === 'saved') {
      setDirty(dirtyKey, null);
      onClose();
    }
  }

  const fileChanged = files.length !== original.length || files.some((f, i) => !original[i] || !sameFile(f.file, original[i]));
  return (
    <section className={styles.form} aria-labelledby="material-form-title">
      <h2 className={editing ? 'sr-only' : ps.sectionTitle} id="material-form-title">
        {editing ? '자료 수정' : '자료 올리기'}
      </h2>
      {errors[FORM_ERROR] && <ErrorBand>{errors[FORM_ERROR]}</ErrorBand>}
      <Field label="제목" error={errors.title}>
        {(p) => <input {...p} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />}
      </Field>
      <Field label="주차" help="주차를 정하면 크루방 그 주차 칸에도 보여요.">
        {(p) => (
          <select {...p} value={week} onChange={(e) => setWeek(e.target.value)}>
            <option value="common">공통 (주차 없음)</option>
            {Array.from({ length: PROGRAM_WEEKS }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}주차
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="설명" optional error={errors.description} multiline>
        {(p) => <textarea {...p} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />}
      </Field>
      <div className={styles.modes} role="radiogroup" aria-label="올리는 방식">
        {(['file', 'link'] as const).map((m) => (
          <label key={m} className={styles.mode}>
            <input type="radio" name="material-mode" checked={mode === m} onChange={() => setMode(m)} /> {m === 'file' ? '파일' : '링크'}
          </label>
        ))}
      </div>
      {mode === 'file' ? (
        <div className={styles.fileField}>
          <p className={styles.note}>
            한 번에 파일은 <b>{MAX_MATERIAL_FILES}개까지</b> 올릴 수 있어요. 더 많으면 <b>ZIP 파일 하나로 묶어서</b> 올려 주세요. ({ALLOWED_LABEL} · 파일당 {formatSize(MAX_MATERIAL_FILE_SIZE)})
          </p>
          {files.length > 0 && (
            <FileList
              label={`올린 파일 ${files.length}개`}
              rows={files.map(({ file, replaced, checking }, i) => ({
                key: `${file.name}-${file.size}-${i}`,
                file,
                tag: editing && (replaced || !original.some((o) => sameFile(o, file))) ? <FileTag strong>{replaced ? '바뀜' : '새 파일'}</FileTag> : undefined,
                note: (
                  <>
                    {checking ? <span className={styles.checking}>안전 검사 중…</span> : <span className={styles.checked}>검사 끝</span>}
                    {replaced ? ` · 이전: ${replaced.name}` : ''}
                  </>
                ),
                action: (
                  <>
                    {editing && (
                      <Button
                        size="sm"
                        variant="quiet"
                        onClick={() => {
                          replaceIdx.current = i;
                          inputRef.current?.click();
                        }}
                        aria-label={`${file.name} 다른 파일로 바꾸기`}
                      >
                        바꾸기
                      </Button>
                    )}
                    {replaced ? (
                      <Button size="sm" variant="quiet" onClick={() => setFiles((cur) => cur.map((x, k) => (k === i ? { file: replaced, checking: false } : x)))} aria-label={`${file.name} 되돌리기`}>
                        되돌리기
                      </Button>
                    ) : (
                      <Button size="sm" variant="quiet" onClick={() => setFiles((cur) => cur.filter((_, k) => k !== i))} aria-label={`${file.name} 빼기`}>
                        빼기
                      </Button>
                    )}
                  </>
                ),
              }))}
            />
          )}
          <input ref={inputRef} type="file" multiple className="sr-only" tabIndex={-1} accept=".pdf,.docx,.hwp,.hwpx,.pptx,.xlsx,.jpg,.jpeg,.png,.zip" onChange={(e) => pick(e.target.files)} />
          <div className={styles.pick}>
            <Button
              size="sm"
              onClick={() => {
                replaceIdx.current = null;
                inputRef.current?.click();
              }}
              disabled={files.length >= MAX_MATERIAL_FILES}
            >
              {files.length ? '파일 추가' : '파일 고르기'}
            </Button>
            <span className={ps.muted}>{files.length >= MAX_MATERIAL_FILES ? `${MAX_MATERIAL_FILES}개를 모두 올렸어요. 더하려면 하나를 빼거나 ZIP으로 묶어 주세요.` : `${files.length} / ${MAX_MATERIAL_FILES}`}</span>
          </div>
          {editing && fileChanged && <p className={styles.note}>파일이 바뀌었어요. 저장하면 <b>새 판</b>이 되고 지금 판은 ‘이전 판’에 남아요.</p>}
          {editing && !fileChanged && <p className={ps.muted}>제목·설명·주차만 고치면 판은 그대로예요.</p>}
        </div>
      ) : (
        <Field label="링크">{(p) => <input {...p} type="url" inputMode="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />}</Field>
      )}
      {(errors.source || fileMsg) && (
        <p className={styles.error} role="alert">
          {errors.source ?? fileMsg}
        </p>
      )}
      <p className={ps.muted}>시연용이라 파일 이름과 크기만 기록하고, 실제 파일은 저장하지 않아요.</p>
      <div className={ps.actions}>
        <Button variant="action" busy={busy} onClick={() => void save()}>
          {editing ? '저장' : '올리기'}
        </Button>
        <Button
          onClick={() => {
            setDirty(dirtyKey, null);
            onClose();
          }}
          disabled={busy}
        >
          취소
        </Button>
      </div>
    </section>
  );
}
