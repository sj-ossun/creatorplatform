import { useEffect, useRef } from 'react';
import { Tag } from '../../components/Tag/Tag';
import { crewProfile } from '../../domain/crewProfile';
import type { ShowcaseView } from '../../domain/showcase';
import { ROLE_LABEL } from '../../domain/types';
import { ShowcaseThumb } from './ShowcaseThumb';
import styles from './Showcase.module.css';

/**
 * 우수 사례 한 건 (크루 로그인 후, 2026-12-08 견본 17 사용자 확정).
 * 한 박스: 왼쪽 16:9 썸네일(박스 왼쪽 끝까지) | 오른쪽 설명(세로 가운데). 휴대폰은 썸네일 위 · 설명 아래.
 * 설명 순서: 크루·미션·크리에이터(작은 글자) → 성과 한 줄 → 학습 포인트 → [제출한 영상 ↗] [게시물 보기 ↗](주소 있을 때만).
 * 썸네일을 누르면 제출한 영상이 새 창으로 열린다. 조회수 칸은 없앴다.
 */
export function ShowcaseCard({ view, focus = false }: { view: ShowcaseView; focus?: boolean }) {
  // 홈 우수 사례 카드에서 열면 그 사례로 스크롤하고 표시한다
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!focus) return;
    ref.current?.scrollIntoView({ block: 'center' });
    ref.current?.focus({ preventScroll: true });
  }, [focus]);
  const { category } = crewProfile(view.crew);
  return (
    <article ref={ref} tabIndex={focus ? -1 : undefined} className={styles.card} data-focus={focus || undefined} aria-label={`${view.creator.name} 우수 사례`}>
      <div className={styles.cardThumb}>
        <ShowcaseThumb view={view} href />
      </div>
      <div className={styles.cardBody}>
        <div className={styles.cardHead}>
          {category && <span className={styles.category}>{category}</span>}
          <span className={styles.crew}>
            {view.crew.name} 크루 · {view.creator.name} 크리에이터
          </span>
          <Tag variant="sim">시연용 가상 사례</Tag>
        </div>
        <p className={styles.crew}>미션: {view.mission.title}</p>
        {view.showcase.headline && <h3 className={styles.title}>{view.showcase.headline}</h3>}
        <p className={styles.lp}>
          <span className={styles.lpLabel}>학습 포인트</span> {view.showcase.comment}
          <span className={styles.small}>
            {' '}
            · {view.author.name} {ROLE_LABEL[view.author.role]}이 골랐어요
          </span>
        </p>
        <div className={styles.links}>
          {view.videoFormat === 'link' && (
            <a className={styles.linkBtn} href={view.videoUrl} target="_blank" rel="noopener noreferrer">
              제출한 영상 ↗<span className="sr-only"> (새 창)</span>
            </a>
          )}
          {view.postUrl && (
            <a className={styles.linkBtn} href={view.postUrl} target="_blank" rel="noopener noreferrer">
              게시물 보기 ↗<span className="sr-only"> (새 창)</span>
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
