import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button/Button';
import { ErrorBand, Field } from '../../components/Field/Field';
import { SAVE_FAILED } from '../../components/FeedbackComposer/FeedbackComposer';
import { editSubmission, FORM_ERROR, submit, validateSubmission, type CommandResult, type FieldErrors } from '../../domain/commands';
import { deliverableOf } from '../../domain/queries';
import { ALLOWED_LABEL, checkFile, FILE_ERR, MAX_SUBMIT_FILES, MAX_SUBMIT_FILE_SIZE, formatSize, sameFile, toSubmittedFile } from '../../domain/files';
import { FileList } from '../../components/FileList/FileList';
import type { AppData, ID, SubmittedFile } from '../../domain/types';
import type { Mission } from '../../domain/types';
import { useDirty, useStore } from '../../state/AppStore';
import { pageStyles as ps } from '../common/Page';
import styles from './SubmitForm.module.css';

interface Props {
  mission: Mission;
  resubmit: boolean;
  onClose: (saved: boolean) => void;
  /** UI 개선 B: 미션 상세에 처음부터 펼쳐 둔 폼. 자동 초점·취소 버튼이 없다 */
  inline?: boolean;
  /** 검토 전 수정 (2026-11-18): 최신 차수의 내용을 그 자리에서 고친다. 지금 내용이 미리 들어 있다 */
  edit?: boolean;
}

/** 최초 제출(F-03)·수정본 제출(F-06). 미션 상세에서는 처음부터 펼쳐 둔다(inline). */
export function SubmitForm({ mission, resubmit, onClose, inline = false, edit = false }: Props) {
  const { data, user, execute, busy, setDirty, confirm } = useStore();
  // 검토 5번: 수정본을 낼 때는 지난 제출 내용(링크)을 미리 채운다. 같은 링크 그대로 내도 된다
  const current = edit ? latestVersionOf(data, mission.id, user.id) : undefined;
  const previous = edit ? (current?.content ?? '') : resubmit ? latestContent(data, mission.id, user.id) : '';
  const initialDescription = current?.description ?? '';
  const initialNote = current?.changeNote ?? '';
  const [content, setContent] = useState(previous);
  const [description, setDescription] = useState(initialDescription);
  const [changeNote, setChangeNote] = useState(initialNote);
  // 2026-11-23 파일 (최대 3개). 다시 내거나 고칠 때는 지난 파일을 미리 넣는다. 안전 검사는 시연용으로 잠깐 '검사 중'을 보여준다
  const initialFiles = (edit ? current?.files : resubmit ? latestVersionOf(data, mission.id, user.id)?.files : undefined) ?? [];
  const [files, setFiles] = useState<{ file: SubmittedFile; checking: boolean }[]>(() => initialFiles.map((file) => ({ file, checking: false })));
  const [fileMsg, setFileMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveFailed, setSaveFailed] = useState(false);
  const firstRef = useRef<HTMLElement | null>(null);
  const dirtyKey = `submit-${mission.id}`;
  const filesChanged = files.length !== initialFiles.length || files.some((f, i) => !sameFile(f.file, initialFiles[i]));
  const dirty = content.trim() !== previous.trim() || description.trim() !== initialDescription.trim() || changeNote.trim() !== initialNote.trim() || filesChanged;

  function pickFiles(list: FileList | null) {
    if (!list) return;
    let next = [...files];
    let msg: string | null = null;
    for (const f of Array.from(list)) {
      if (next.length >= MAX_SUBMIT_FILES) {
        msg = `‘${f.name}’은 올리지 않았어요. ${FILE_ERR.tooMany}`;
        break;
      }
      const e = checkFile(f, MAX_SUBMIT_FILE_SIZE);
      if (e) {
        msg = `‘${f.name}’: ${e}`;
        continue;
      }
      const sf = toSubmittedFile(f);
      if (next.some((x) => sameFile(x.file, sf))) continue;
      next = [...next, { file: sf, checking: true }];
      window.setTimeout(() => setFiles((cur) => cur.map((x) => (sameFile(x.file, sf) ? { ...x, checking: false } : x))), 700);
    }
    setFiles(next);
    setFileMsg(msg);
    setErrors((prev) => {
      const { files: _f, ...rest } = prev;
      void _f;
      return rest;
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  }
  useDirty(dirtyKey, dirty, '작성 중인 제출 내용은 사라져요.');

  useEffect(() => {
    if (!inline) firstRef.current?.focus();
  }, [inline]);

  function revalidate(next: { content: string; changeNote: string }) {
    if (Object.keys(errors).length === 0) return;
    const fresh = validateSubmission(mission, { missionId: mission.id, description, ...next }, resubmit);
    setErrors((prev) => {
      const out: FieldErrors = {};
      for (const k of Object.keys(prev)) if (fresh[k]) out[k] = fresh[k];
      return out;
    });
  }

  async function save() {
    setSaveFailed(false);
    if (files.some((f) => f.checking)) {
      setErrors({ files: '파일 안전 검사가 끝나면 제출할 수 있어요.' });
      return;
    }
    const input = { missionId: mission.id, content, description, changeNote, files: files.map((f) => f.file) };
    const out = await execute(
      (d): CommandResult<unknown> => (edit ? editSubmission(d, user.id, input, new Date().toISOString()) : submit(d, user.id, input, new Date().toISOString())),
      () => (edit ? '제출 내용을 수정했어요. 캠프장은 수정한 내용으로 검토해요.' : resubmit ? '수정본을 제출했어요.' : '제출했어요. 캠프장 검토를 기다리고 있어요.'),
    );
    if (out.status === 'invalid') {
      setErrors(out.errors);
      const first = ['changeNote', 'content'].find((k) => out.errors[k]);
      if (first) document.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus();
    } else if (out.status === 'save_failed') {
      setSaveFailed(true);
    } else if (out.status === 'saved') {
      setDirty(dirtyKey, null);
      setContent('');
      setDescription('');
      setChangeNote('');
      onClose(true);
    }
  }

  async function cancel() {
    if (dirty) {
      const go = await confirm({
        title: '저장하지 않고 닫을까요?',
        body: '작성 중인 제출 내용은 사라져요.',
        stayLabel: '계속 작성',
        goLabel: '닫기',
      });
      if (!go) return;
      setDirty(dirtyKey, null);
    }
    onClose(false);
  }

  const isLink = mission.format === 'link';

  return (
    <form
      className={ps.form}
      noValidate
      aria-label={edit ? '제출 내용 수정' : resubmit ? '수정본 제출' : '제출'}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {resubmit && (
        <Field
          label="수정한 내용"
          error={errors.changeNote}
          multiline
          help="캠프장이 이전 제출과 무엇이 달라졌는지 알 수 있게 적어 주세요."
        >
          {(p) => (
            <textarea
              {...p}
              ref={(el) => {
                firstRef.current = el;
              }}
              data-field="changeNote"
              rows={3}
              value={changeNote}
              onChange={(e) => {
                setChangeNote(e.target.value);
                revalidate({ content, changeNote: e.target.value });
              }}
            />
          )}
        </Field>
      )}
      <Field
        label={isLink ? '영상 링크' : '제출 내용'}
        error={errors.content}
        multiline={!isLink}
        help={
          edit
            ? isLink
              ? '지금 링크가 들어 있어요. 바꿀 때만 고치세요.'
              : '지금 제출 내용이 들어 있어요. 고칠 부분만 고치세요.'
            : resubmit && previous
            ? content.trim() === previous.trim()
              ? isLink
                ? '지난 제출 링크를 그대로 넣어 뒀어요. 링크가 바뀌었을 때만 고치세요.'
                : '지난 제출 내용을 넣어 뒀어요. 고칠 부분만 고치세요.'
              : isLink
                ? '새 링크로 내요.'
                : undefined
            : isLink
              ? '검토용 영상 공유 링크를 넣어 주세요. 주소 형식만 확인하고, 링크가 열리는지는 확인하지 않아요.'
              : undefined
        }
      >
        {(p) =>
          isLink ? (
            <input
              {...p}
              ref={(el) => {
                if (!resubmit) firstRef.current = el;
              }}
              data-field="content"
              type="url"
              inputMode="url"
              autoComplete="off"
              placeholder="https://"
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                revalidate({ content: e.target.value, changeNote });
              }}
            />
          ) : (
            <textarea
              {...p}
              ref={(el) => {
                if (!resubmit) firstRef.current = el;
              }}
              data-field="content"
              rows={6}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                revalidate({ content: e.target.value, changeNote });
              }}
            />
          )
        }
      </Field>
      <div className={styles.fileField} role="group" aria-labelledby={`files-${mission.id}`}>
        <p className={styles.fileLabel} id={`files-${mission.id}`}>
          파일 <span className={styles.optional}>(선택) 최대 {MAX_SUBMIT_FILES}개 · 파일당 {formatSize(MAX_SUBMIT_FILE_SIZE)}</span>
        </p>
        <p className={styles.fileNote}>
          파일은 <b>{MAX_SUBMIT_FILES}개까지</b> 올릴 수 있어요. 더 많으면 <b>ZIP 파일 하나로 묶어서</b> 올려 주세요. ({ALLOWED_LABEL}, 영상은 링크로)
        </p>
        {files.length > 0 && (
          <FileList
            label={`올린 파일 ${files.length}개`}
            rows={files.map(({ file, checking }) => ({
              key: `${file.name}-${file.size}`,
              file,
              note: checking ? <span className={styles.checking}>안전 검사 중…</span> : <span className={styles.checked}>검사 끝</span>,
              action: (
                <button type="button" className={styles.removeFile} onClick={() => setFiles((cur) => cur.filter((x) => !sameFile(x.file, file)))} aria-label={`${file.name} 삭제`}>
                  삭제
                </button>
              ),
            }))}
          />
        )}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="sr-only"
          id={`file-input-${mission.id}`}
          accept=".pdf,.docx,.hwp,.hwpx,.pptx,.xlsx,.jpg,.jpeg,.png,.zip"
          onChange={(e) => pickFiles(e.target.files)}
          tabIndex={-1}
        />
        <div className={styles.fileActions}>
          <Button size="sm" onClick={() => fileInputRef.current?.click()} disabled={files.length >= MAX_SUBMIT_FILES}>
            파일 고르기
          </Button>
          <span className={styles.optional}>{files.length >= MAX_SUBMIT_FILES ? `${MAX_SUBMIT_FILES}개를 모두 올렸어요. 바꾸려면 하나를 삭제하고 올려 주세요.` : `${files.length} / ${MAX_SUBMIT_FILES}`}</span>
        </div>
        {(fileMsg || errors.files) && (
          <p className={styles.fileError} role="alert">
            {errors.files ?? fileMsg}
          </p>
        )}
        <p className={styles.optional}>시연용이라 파일 이름과 크기만 기록하고, 실제 파일은 저장하지 않아요.</p>
      </div>
      {resubmit && !edit ? (
        // 다시 낼 때는 '수정한 내용' 하나만 보이고 설명은 접어 둔다
        <details className={ps.fold} open={description !== '' || undefined}>
          <summary className={ps.foldSummary}>설명 더하기 (선택)</summary>
          <Field label="설명" optional multiline>
            {(p) => <textarea {...p} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />}
          </Field>
        </details>
      ) : (
        <Field label="설명" optional multiline>
          {(p) => <textarea {...p} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />}
        </Field>
      )}

      {errors[FORM_ERROR] && <ErrorBand>{errors[FORM_ERROR]}</ErrorBand>}
      {saveFailed && <ErrorBand>{SAVE_FAILED}</ErrorBand>}
      <div className={ps.actions}>
        <Button type="submit" variant="action" busy={busy}>
          {edit ? '수정 내용 저장' : resubmit ? '수정본 제출하기' : '제출하기'}
        </Button>
        {!inline && (
          <Button onClick={() => void cancel()} disabled={busy}>
            취소
          </Button>
        )}
      </div>
    </form>
  );
}

/** 이 캠프원이 이 미션에 마지막으로 낸 내용 (없으면 빈 값) */
function latestContent(data: AppData, missionId: ID, memberId: ID): string {
  const d = deliverableOf(data, missionId, memberId);
  return (d && data.versions.find((v) => v.id === d.latestVersionId)?.content) ?? '';
}

/** 이 캠프원이 이 미션에 마지막으로 낸 차수 */
function latestVersionOf(data: AppData, missionId: ID, memberId: ID) {
  const d = deliverableOf(data, missionId, memberId);
  return d ? data.versions.find((v) => v.id === d.latestVersionId) : undefined;
}
