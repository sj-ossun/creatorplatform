import { describe, expect, it } from 'vitest';
import { createSeed, refreshDemoExamples } from './seed';

// 2026-12-08: 예전에 저장된 시연 데이터도 우수 사례 예시(갈비찜 커버·문구)가 보이게
const T0 = '2026-11-09T01:00:00.000Z';

describe('저장된 시연 데이터의 예시 기록 맞추기', () => {
  it('예전 예시(커버 없음·조회수 문구·비빔국수 설명)를 갈비찜 예시로 바꿈', () => {
    const seed = createSeed(T0);
    const old = {
      ...seed,
      showcases: seed.showcases.map((s) => (s.id === 'showcase-junho-1' ? { ...s, headline: '첫 장면 3초 숏폼으로 조회수 8만 회를 넘었어요', comment: '첫 3초에 비빔국수가 바로 보여 끝까지 보게 되는 영상이에요.', demoCover: undefined } : s)),
      versions: seed.versions.map((v) => (v.id === 'version-junho-1' ? { ...v, description: '을지로 국숫집. 첫 장면에 비빔국수를 바로 보여줬어요.', demoCover: undefined } : v)),
    };
    const d = refreshDemoExamples(old);
    const sc = d.showcases.find((s) => s.id === 'showcase-junho-1')!;
    expect(sc.demoCover).toBe('galbi');
    expect(sc.headline).not.toContain('조회수');
    expect(sc.comment).not.toContain('비빔국수');
    expect(d.versions.find((v) => v.id === 'version-junho-1')!.description).toContain('갈비찜');
    expect(d.versions.find((v) => v.id === 'version-junho-1')!.demoCover).toBe('galbi');
    // 다른 기록은 그대로
    expect(d.users).toBe(old.users);
  });

  it('이미 지금 예시이거나 사용자가 바꾼 설명이면 건드리지 않음', () => {
    const seed = createSeed(T0);
    expect(refreshDemoExamples(seed)).toBe(seed);
    const edited = { ...seed, versions: seed.versions.map((v) => (v.id === 'version-junho-1' ? { ...v, description: '직접 쓴 설명' } : v)) };
    expect(refreshDemoExamples(edited).versions.find((v) => v.id === 'version-junho-1')!.description).toBe('직접 쓴 설명');
  });
});
