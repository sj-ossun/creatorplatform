import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import type { CommandResult } from './commands';
import { answerShowcaseConsent, designateShowcase, isEligible, removeShowcase, setShowcasePostUrl, SHOWCASE_ERR, showcaseViews } from './showcase';
import { getDeliverable } from './queries';
import type { AppData } from './types';

// 2026-12-08 견본 17: 우수 사례 조건 = 검토 완료 · 게시물 주소(선택) · 조회수 칸 없음
const T0 = '2026-11-09T01:00:00.000Z';
const must = <T,>(r: CommandResult<T>) => {
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r;
};
/** 게시 기록이 없는 검토 완료 결과물을 만든다 (준호 결과물의 게시 기록을 지움) */
function noPost(d: AppData): AppData {
  return { ...d, posts: d.posts.filter((p) => p.deliverableId !== 'deliverable-junho') };
}

describe('우수 사례 조건 (견본 17)', () => {
  it('게시 기록이 없어도 검토 완료면 소개할 수 있고, 공개 뒤 [제출한 영상] 링크가 있음', () => {
    let d = noPost(must(removeShowcase(createSeed(T0), 'user-jihun', 'deliverable-junho')).data);
    expect(isEligible(d, getDeliverable(d, 'deliverable-junho')!)).toBe(true);
    d = must(designateShowcase(d, 'user-jihun', 'deliverable-junho', '첫 장면이 좋아요', T0, '첫 3초 숏폼')).data;
    d = must(answerShowcaseConsent(d, 'user-junho', 'deliverable-junho', true, T0)).data;
    const [v] = showcaseViews(d);
    expect(v.videoUrl).toBe('https://example.com/share/junho-food-v1');
    expect(v.postUrl).toBeUndefined();
  });

  it('게시물 주소는 https:// 링크만, 크리에이터만 넣고 동의한 뒤에도 고칠 수 있음', () => {
    let d = noPost(must(removeShowcase(createSeed(T0), 'user-jihun', 'deliverable-junho')).data);
    d = must(designateShowcase(d, 'user-jihun', 'deliverable-junho', '좋아요', T0, '성과')).data;
    const bad = answerShowcaseConsent(d, 'user-junho', 'deliverable-junho', true, T0, 'youtube.com/abc');
    expect(!bad.ok && bad.errors.postUrl).toBe(SHOWCASE_ERR.postUrl);
    expect(answerShowcaseConsent(d, 'user-junho', 'deliverable-junho', true, T0, 'http://youtube.com/abc').ok).toBe(false);
    d = must(answerShowcaseConsent(d, 'user-junho', 'deliverable-junho', true, T0, ' https://youtube.com/shorts/abc ')).data;
    expect(showcaseViews(d)[0].postUrl).toBe('https://youtube.com/shorts/abc');
    expect(setShowcasePostUrl(d, 'user-minji', 'deliverable-junho', 'https://a.com/x').ok).toBe(false);
    d = must(setShowcasePostUrl(d, 'user-junho', 'deliverable-junho', 'https://instagram.com/p/xyz')).data;
    expect(showcaseViews(d)[0].postUrl).toBe('https://instagram.com/p/xyz');
    d = must(setShowcasePostUrl(d, 'user-junho', 'deliverable-junho', '')).data;
    expect(showcaseViews(d)[0].postUrl).toBeUndefined();
  });
});
