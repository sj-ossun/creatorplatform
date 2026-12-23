import { useStore } from '../../state/AppStore';
import { LP_ART } from './landingArt';
import styles from './Landing.module.css';

/**
 * 공개 홈. 2026-12-23 견본 23(사용자 승인): 특징 3칸·크루원 후기·이번 주 미션·우수 사례·[이번 주 미션 보기]를 빼고
 *   첫 화면 → 카테고리(이름만, 아래 가운데) → 이용 방법 → 마무리 순서. 카페 → 패션.
 * 그림은 모두 장식(aria-hidden). 주황 버튼은 '로그인하고 시작하기' 하나.
 */
const CATEGORIES = ['푸드', '여행', '패션', '뷰티', '리빙'] as const;
const TILE_CLASS: Record<string, string> = { 푸드: 't-food', 여행: 't-travel', 패션: 't-fashion', 뷰티: 't-beauty', 리빙: 't-living' };

const STEPS = [
  { chip: '목표 · 기준 · 마감', tone: 't-food', title: '미션 확인', text: '미션 화면 하나에서 기준을 보고 바로 제출해요.' },
  { chip: '완료 또는 피드백', tone: 't-travel', title: '제출하고 피드백 받기', text: '크루장이 제출물을 보고 고칠 점을 알려줘요.' },
  { chip: '지워지지 않아요', tone: 't-living', title: '활동 기록 이어가기', text: '제출과 피드백이 차례로 쌓이고 내 성과에 남아요.' },
];

const Spark = ({ className, style }: { className?: string; style?: React.CSSProperties }) => (
  <svg className={`${styles.spark} ${className ?? ''}`} style={style} aria-hidden="true">
    <use href="#lp-i-spark" />
  </svg>
);
const Art = ({ svg, className }: { svg: string; className?: string }) => <div className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;

export function Landing() {
  const { navigate } = useStore();
  const login = (from: Parameters<typeof navigate>[0] = { screen: 'home' }) => void navigate({ screen: 'login', from } as Parameters<typeof navigate>[0]);

  return (
    <div className={styles.page}>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
        <defs dangerouslySetInnerHTML={{ __html: LP_ART.defs }} />
      </svg>

      <section className={styles.hero} aria-labelledby="hero-title">
        <Spark className={styles.s1} />
        <Spark className={styles.s2} />
        <Spark className={styles.s3} />
        <div className={styles.orbit} aria-hidden="true" />
        <span className={styles.eyebrow}>크리에이터 크루 플랫폼 넥크크 (Next Creator Crew)</span>
        <h1 id="hero-title">
          혼자 만드는 콘텐츠에서,
          <br />
          함께{' '}
          <span className={styles.pill} aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path fill="#fff" d="M7 4.5v15a1 1 0 0 0 1.5.86l12.6-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z" />
            </svg>
          </span>{' '}
          <span className={styles.hl}>성장하는 크루로.</span>
        </h1>
        <p className={styles.sub}>
          미션을 통해 피드백을 나누고, 배우고, 채널 성장에 수익화까지.
          <br />
          크루장이 멘토가 되어 여러분과 함께합니다!
        </p>
        <div className={styles.cta}>
          <button type="button" className={styles.btnPrimary} onClick={() => login()}>
            로그인하고 시작하기
          </button>
        </div>
        <p className={styles.note}>시연용 가상 계정으로 로그인해요 · 크루 합류는 운영팀이 따로 안내해요</p>
      </section>

      <ul className={styles.tiles} aria-label="크루 카테고리">
        {CATEGORIES.map((c) => (
          <li key={c} className={`${styles.tile} ${TILE_CLASS[c]}`}>
            <Art svg={LP_ART.tiles[c]} className={styles.obj} />
            <b>{c}</b>
          </li>
        ))}
      </ul>

      <section className={`${styles.section} ${styles.plain}`} id="landing-steps" aria-labelledby="lps-title">
        <div className={styles.head}>
          <div>
            <p className={styles.kicker}>
              <svg aria-hidden="true">
                <use href="#lp-i-spark" />
              </svg>
              이용 방법
            </p>
            <h2 id="lps-title">미션 하나가 기록으로 남기까지</h2>
          </div>
        </div>
        <ol className={styles.steps}>
          {STEPS.map((s, i) => (
            <li key={s.title} className={styles.step}>
              <span className={`${styles.chip} ${s.tone}`}>{s.chip}</span>
              <div className={styles.n} aria-hidden="true">
                {i + 1}
              </div>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.finale} aria-labelledby="lpf-title">
        <Spark style={{ left: '8%', top: 30 }} />
        <Spark style={{ right: '10%', bottom: 36, width: 16, height: 16 }} />
        <h2 id="lpf-title">
          혼자보다 크루와 함께
          <br />
          <span className={styles.hl2}>더 꾸준히</span> 만들어요
        </h2>
        <p>
          가입이 승인된 후 정식으로 크루에 합류하게 됩니다.
          <br />
          크루 합류에 관한 내용은 운영팀에게 문의해 주세요!
        </p>
        <button type="button" className={styles.finaleBtn} onClick={() => login()}>
          로그인하고 시작하기
        </button>
      </section>
    </div>
  );
}
