import { useState } from 'react';
import { feedbacksForVersion, getUser, versionsOf } from '../../domain/queries';
import { editedAtLabel, formatDetail } from '../../domain/time';
import type { AppData, Deliverable, ID, SubmissionFormat } from '../../domain/types';
import { Icon } from '../Icon/Icon';
import { SubmissionCover } from '../SubmissionCover/SubmissionCover';
import { FileList, FileTag } from '../FileList/FileList';
import { sameFile } from '../../domain/files';
import { StatusChip } from '../StatusChip/StatusChip';
import { Tag } from '../Tag/Tag';
import styles from './VersionTimeline.module.css';

interface Props {
  data: AppData;
  deliverable: Deliverable;
  format: SubmissionFormat;
  /** 알림에서 연 피드백. 해당 버전 상자를 표시한다 */
  highlightFeedbackId?: ID;
  /** 제출물 커버(링크 제출)의 대체 커버 색 */
  category?: string | null;
  /** 크루장 화면: 고친 제출에 '제출 후 수정함'과 '고치기 전 내용 보기'를 보여준다 */
  showEditHistory?: boolean;
}

export function ExternalLink({ href }: { href: string }) {
  return (
    <a className={styles.link} href={href} target="_blank" rel="noopener noreferrer">
      {href}
      <Icon name="external" />
      <span className="sr-only">(새 탭에서 열림)</span>
    </a>
  );
}

/** 버전 기록 (디자인 6.9). 최신이 맨 위, 피드백은 해당 버전 바로 아래. */
export function VersionTimeline({ data, deliverable, format, highlightFeedbackId, category, showEditHistory = false }: Props) {
  const versions = versionsOf(data, deliverable.id);
  const [showAll, setShowAll] = useState(false);
  const highlightVersionId = highlightFeedbackId
    ? data.feedbacks.find((f) => f.id === highlightFeedbackId)?.versionId
    : undefined;
  const hiddenCount = versions.length > 2 ? versions.length - 2 : 0;
  const visible = showAll || hiddenCount === 0
    ? versions
    : versions.filter((v, i) => i < 2 || v.id === highlightVersionId);

  return (
    <div className={styles.wrap}>
      <ol className={styles.versions} aria-label="제출 기록">
        {visible.map((v, index) => {
          const latest = index === 0;
          // v2 (사용자 확정): 바로 앞 제출과 같은 링크로 다시 냈으면 '지난 링크와 같음'
          const prev = versions[versions.indexOf(v) + 1];
          const sameLink = format === 'link' && !!prev && prev.content.trim() === v.content.trim();
          const feedbacks = feedbacksForVersion(data, v.id);
          return (
            <li key={v.id} className={styles.version} data-latest={latest || undefined}>
              <span className={styles.dot} aria-hidden="true" />
              <div className={styles.vhead}>
                <h3 className={styles.vtitle}>{v.number}차 제출</h3>
                <time dateTime={v.submittedAt} className={styles.time}>
                  {formatDetail(v.submittedAt)}
                </time>
                {v.late && <Tag>기한 후 제출</Tag>}
                {v.edits && v.edits.length > 0 && (
                  <span className={styles.editedTag}>
                    {showEditHistory ? '제출 후 수정함 · ' : ''}
                    <time dateTime={v.edits.at(-1)!.at}>{editedAtLabel(v.edits.at(-1)!.at, v.submittedAt)}</time>
                    {showEditHistory ? '' : ' 수정함'}
                  </span>
                )}
                {latest && <span className="sr-only">(최신)</span>}
              </div>
              <div className={styles.boxRow}>
              {/* 제출물 커버 (1단계): 링크 제출만. 링크는 상자 안에 따로 있어 커버는 장식 */}
              {format === 'link' && <SubmissionCover content={v.content} format={format} category={category} size="row" />}
              <dl className={styles.box} data-highlight={v.id === highlightVersionId || undefined}>
                <div>
                  <dt>{format === 'link' ? '영상 링크' : '제출 내용'}</dt>
                  <dd className={format === 'text' ? styles.prose : undefined}>
                    {format === 'link' ? (
                      <>
                        <ExternalLink href={v.content} />
                        {sameLink && <span className={styles.sameMark}>지난 링크와 같음</span>}
                      </>
                    ) : (
                      v.content
                    )}
                  </dd>
                </div>
                {v.changeNote && (
                  <div>
                    <dt>수정한 내용</dt>
                    <dd className={styles.prose}>{v.changeNote}</dd>
                  </div>
                )}
                {v.description && (
                  <div>
                    <dt>설명</dt>
                    <dd className={styles.prose}>{v.description}</dd>
                  </div>
                )}
              </dl>
              </div>
              {v.files && v.files.length > 0 && (
                <div className={styles.files}>
                  <p className={styles.filesHead}>
                    제출 파일 {v.files.length}개 <span className={styles.muted}>· 시연용이라 내려받기는 없어요</span>
                  </p>
                  <FileList
                    label={`${v.number}차 제출 파일`}
                    rows={v.files.map((f) => {
                      const prevFiles = prev?.files;
                      const tag = !prevFiles || v.number === 1 ? undefined : prevFiles.some((p) => sameFile(p, f)) ? <FileTag>{prev!.number}차와 같음</FileTag> : <FileTag strong>바뀜·새 파일</FileTag>;
                      return { key: `${f.name}-${f.size}`, file: f, tag };
                    })}
                  />
                </div>
              )}
              {showEditHistory && v.edits && v.edits.length > 0 && (
                <details className={styles.editFold}>
                  <summary>고치기 전 내용 보기 ({v.edits.length}번 고침)</summary>
                  <ol className={styles.editList}>
                    {[...v.edits].reverse().map((e) => (
                      <li key={e.at}>
                        <span className={styles.time}>
                          <time dateTime={e.at}>{editedAtLabel(e.at, v.submittedAt)}</time>에 고치기 전
                        </span>
                        <span>
                          {format === 'link' ? '링크' : '내용'}: <s>{e.content}</s>
                        </span>
                        {e.description && (
                          <span>
                            설명: <s>{e.description}</s>
                          </span>
                        )}
                        {e.changeNote && (
                          <span>
                            수정한 내용: <s>{e.changeNote}</s>
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
              {feedbacks.map((f) => (
                <section
                  key={f.id}
                  className={styles.feedback}
                  data-result={f.result}
                  aria-label={`${v.number}차 제출 피드백`}
                  data-highlight={f.id === highlightFeedbackId || undefined}
                >
                  <div className={styles.fhead}>
                    <span className={styles.author}>{getUser(data, f.authorId)?.name} 크루장</span>
                    <StatusChip status={f.result} />
                    <time dateTime={f.createdAt} className={styles.time}>
                      {formatDetail(f.createdAt)}
                    </time>
                  </div>
                  {f.comment ? (
                    <p className={styles.prose}>{f.comment}</p>
                  ) : (
                    <p className={styles.muted}>남긴 설명이 없어요.</p>
                  )}
                </section>
              ))}
            </li>
          );
        })}
      </ol>
      {hiddenCount > 0 && (
        <button type="button" className={styles.more} onClick={() => setShowAll((s) => !s)} aria-expanded={showAll}>
          {showAll ? '이전 버전 접기' : `이전 버전 보기 (${hiddenCount}개)`}
        </button>
      )}
    </div>
  );
}
