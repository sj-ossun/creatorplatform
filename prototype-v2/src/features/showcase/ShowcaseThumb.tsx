import { SubmissionCover } from '../../components/SubmissionCover/SubmissionCover';
import { crewProfile } from '../../domain/crewProfile';
import type { ShowcaseView } from '../../domain/showcase';
import galbi from '../../assets/showcase-galbi.webp';
import styles from './ShowcaseThumb.module.css';

/**
 * 우수 사례 썸네일 (2026-12-08 견본 17 사용자 확정): 공개 홈 · 로그인 홈 · 우수 사례 페이지 모두 가로 16:9 틀.
 *   유튜브 링크: 공개 썸네일(쇼츠는 가운데 세로 + 양옆 같은 그림 흐림, 롱폼은 꽉 채움) — SubmissionCover 그대로
 *   썸네일을 못 가져오는 링크(인스타그램·틱톡 등): 대체 커버
 *   시연용 예시 사례: 세로 숏폼 모양 일러스트나 가상 쇼츠 썸네일 이미지를 같은 방식(가운데 세로 + 양옆 흐림)으로
 * href 를 주면 제출한 영상을 새 창으로 여는 링크가 된다.
 */
export function ShowcaseThumb({ view, href }: { view: ShowcaseView; href?: boolean }) {
  return (
    <ThumbFrame
      videoUrl={view.videoUrl}
      videoFormat={view.videoFormat}
      category={crewProfile(view.crew).category}
      demo={view.showcase.demoCover}
      label={href ? `${view.creator.name} 제출한 영상 열기` : undefined}
    />
  );
}

/** 사례가 아직 공개 전일 때(공개 동의 상자의 미리보기)도 쓰는 틀 */
export function ThumbFrame({ videoUrl, videoFormat, category, demo, label }: { videoUrl: string; videoFormat: 'link' | 'text'; category?: string | null; demo?: 'food' | 'beauty' | 'galbi'; label?: string }) {
  if (!demo) return <SubmissionCover content={videoUrl} format={videoFormat} category={category} label={label} />;
  const inner = (
    <>
      <span className={styles.blur} aria-hidden="true">
        {demo === 'galbi' ? <img src={galbi} alt="" /> : <DemoArt kind={demo} />}
      </span>
      <span className={styles.frame} aria-hidden="true">
        {demo === 'galbi' ? <img src={galbi} alt="" /> : <DemoArt kind={demo} />}
      </span>
      <span className={styles.src}>{demo === 'galbi' ? '시연용 가상 이미지 · 쇼츠' : '시연용 그림 · 쇼츠'}</span>
    </>
  );
  return label && videoFormat === 'link' ? (
    <a className={styles.thumb} href={videoUrl} target="_blank" rel="noopener noreferrer" aria-label={`${label} (새 창)`}>
      {inner}
    </a>
  ) : (
    <span className={styles.thumb} aria-hidden="true">
      {inner}
    </span>
  );
}

/** 세로 숏폼 모양 일러스트 (9:16, 시연용) */
function DemoArt({ kind }: { kind: 'food' | 'beauty' }) {
  if (kind === 'beauty')
    return (
      <svg viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="sc-b-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFD6E2" />
            <stop offset="1" stopColor="#F59AB4" />
          </linearGradient>
        </defs>
        <rect width="90" height="160" fill="url(#sc-b-bg)" />
        <circle cx="45" cy="62" r="24" fill="#FBE3D3" />
        <path d="M21 58c2-20 46-24 48 2-8-9-36-12-48-2Z" fill="#3A2B2B" />
        <ellipse cx="37" cy="63" rx="3" ry="2" fill="#3A2B2B" />
        <ellipse cx="53" cy="63" rx="3" ry="2" fill="#3A2B2B" />
        <path d="M39 75q6 4 12 0" stroke="#E2406F" strokeWidth="3" strokeLinecap="round" fill="none" />
        <rect x="58" y="92" width="12" height="26" rx="2" fill="#3A2B2B" />
        <path d="M60 92V80l8-4v16z" fill="#E2406F" />
        <rect x="10" y="128" width="58" height="7" rx="3.5" fill="#fff" opacity="0.9" />
        <rect x="10" y="139" width="40" height="6" rx="3" fill="#fff" opacity="0.7" />
      </svg>
    );
  return (
    <svg viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sc-f-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE3C7" />
          <stop offset="1" stopColor="#FF9A4D" />
        </linearGradient>
      </defs>
      <rect width="90" height="160" fill="url(#sc-f-bg)" />
      <path d="M58 18 40 70M70 22 46 72" stroke="#7A4A22" strokeWidth="3" strokeLinecap="round" />
      <path d="M44 66c-4 10 6 14 2 24M50 66c-3 10 6 14 2 24M38 68c-4 10 4 14 1 22" stroke="#FFF3D6" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <path d="M14 96h62a31 26 0 0 1-62 0Z" fill="#E5551B" />
      <ellipse cx="45" cy="96" rx="31" ry="7" fill="#C7361A" />
      <path d="M24 95c6-4 12 2 18-2s12 2 18-2 8 2 10 1" stroke="#FFF3D6" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="34" cy="92" r="4" fill="#3FC795" />
      <circle cx="56" cy="92" r="3.5" fill="#FFD23F" />
      <rect x="10" y="132" width="58" height="7" rx="3.5" fill="#fff" opacity="0.9" />
      <rect x="10" y="143" width="40" height="6" rx="3" fill="#fff" opacity="0.7" />
    </svg>
  );
}
