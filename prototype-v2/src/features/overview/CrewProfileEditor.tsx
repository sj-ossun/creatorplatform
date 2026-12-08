import { useState } from 'react';
import { Button } from '../../components/Button/Button';
import { ErrorBand, Field } from '../../components/Field/Field';
import { FORM_ERROR, type FieldErrors } from '../../domain/commands';
import { CREW_CATEGORIES, CREW_INTRO_MAX, CREW_NAME_MAX, CREW_KEYWORD_LEN, CREW_KEYWORD_MAX, crewProfile, updateCrewProfile } from '../../domain/crewProfile';
import { getCrew, getUser } from '../../domain/queries';
import { useDirty, useStore } from '../../state/AppStore';
import { pageStyles as ps } from '../common/Page';
import { BannerView } from '../crew/CrewHomePage';
import { roomSummary } from '../../domain/crewRoom';
import { formatDateOnly } from '../../domain/time';
import styles from './CrewProfileEditor.module.css';

/**
 * 크루 정보: 이름·카테고리·소개·키워드 + 크루방 소개 상자 미리보기 (6-C·2026-12-07 사용자 결정: 담당 관리자만 고친다, 견본 12 안 B).
 * 2026-12-08 견본 16: 크루 현황에서 크루 관리 › 크루 상세로 옮겼다. 버튼 이름은 [정보 수정].
 */
export function CrewProfileEditor({ crewId }: { crewId: string }) {
  const { data, user, execute, busy } = useStore();
  const [now] = useState(() => new Date().toISOString());
  const crew = getCrew(data, crewId)!;
  const profile = crewProfile(crew);
  const [open, setOpen] = useState(false);
  const [intro, setIntro] = useState(profile.intro ?? '');
  const [name, setName] = useState(crew.name);
  const [category, setCategory] = useState(profile.category ?? '');
  const [keywords, setKeywords] = useState(profile.keywords.join(', '));
  const [errors, setErrors] = useState<FieldErrors>({});
  useDirty(`crew-profile-${crewId}`, open && (intro !== (profile.intro ?? '') || keywords !== profile.keywords.join(', ') || name !== crew.name || category !== (profile.category ?? '')), '고치던 크루 정보는 사라져요.');

  if (!open) {
    return (
      <section className={ps.panelPad} aria-labelledby="crew-profile-title">
        <div className={ps.sectionLead}>
          <h3 className={ps.sectionTitle} id="crew-profile-title">
            크루 정보
          </h3>
          <Button
            size="sm"
            onClick={() => {
              setName(crew.name);
              setCategory(profile.category ?? '');
              setIntro(profile.intro ?? '');
              setKeywords(profile.keywords.join(', '));
              setErrors({});
              setOpen(true);
            }}
          >
            정보 수정
          </Button>
        </div>
        <dl className={styles.facts}>
          <dt>크루 이름</dt><dd>{crew.name} <span className={ps.muted}>· 크루방 큰 제목 ‘{crew.name} 크루방’</span></dd>
          <dt>카테고리</dt><dd>{profile.category ?? '없음'}</dd>
          <dt>크루장</dt><dd>{getUser(data, crew.leaderId)?.name ?? '크루장 미정'} <span className={ps.muted}>· 크루장 바꾸기는 다음 단계</span></dd>
          <dt>소개</dt><dd>{profile.intro ?? '소개가 없어요.'}</dd>
          <dt>키워드</dt><dd>{profile.keywords.length ? profile.keywords.map((k) => `#${k}`).join(' ') : '없음'}</dd>
        </dl>
        <p className={styles.previewLabel}>지금 크루방에 보이는 모습</p>
        <BannerView
          preview
          date={formatDateOnly(now, now)}
          category={profile.category}
          leaderName={getUser(data, crew.leaderId)?.name ?? ''}
          name={crew.name}
          intro={profile.intro}
          summary={roomSummary(data, crewId, now)}
        />
        <p className={ps.muted}>담당 운영자만 고칠 수 있어요. 크루방 소개 상자와 공개 홈 ‘크루 둘러보기’에 보여요.</p>
      </section>
    );
  }
  return (
    <form
      className={ps.panelPad}
      noValidate
      aria-label={`${crew.name} 크루 소개 고치기`}
      onSubmit={async (e) => {
        e.preventDefault();
        const out = await execute((d) => updateCrewProfile(d, user.id, crewId, { intro, keywords, name, category: category || undefined }), () => '크루 정보를 저장했어요.');
        if (out.status === 'invalid') setErrors(out.errors);
        else if (out.status === 'saved') setOpen(false);
      }}
    >
      <h3 className={ps.sectionTitle}>크루 정보 고치기</h3>
      <div className={styles.split}>
      <div className={styles.fields}>
      <Field label="크루 이름" error={errors.name} help={`크루방 큰 제목은 ‘${name.trim() || '이름'} 크루방’으로 보여요. ${CREW_NAME_MAX}자 이내`}>
        {(p) => <input {...p} name="crew-name" data-field="name" value={name} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field label="카테고리" error={errors.category} help="광고 제안 받는 사람을 고를 때도 이 카테고리를 써요">
        {(p) => (
          <select {...p} name="crew-category" data-field="category" value={category} onChange={(e) => setCategory(e.target.value)}>
            {!category && <option value="">고르세요</option>}
            {CREW_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        )}
      </Field>
      <Field label="소개 한 줄" error={errors.intro} help={`${CREW_INTRO_MAX}자 이내`}>
        {(p) => <input {...p} name="crew-intro" data-field="intro" value={intro} onChange={(e) => setIntro(e.target.value)} />}
      </Field>
      <Field label="활동 키워드" optional error={errors.keywords} help={`쉼표로 나눠 ${CREW_KEYWORD_MAX}개까지, 하나에 ${CREW_KEYWORD_LEN}자 이내`}>
        {(p) => <input {...p} name="crew-keywords" data-field="keywords" value={keywords} onChange={(e) => setKeywords(e.target.value)} />}
      </Field>
      </div>
      <div className={styles.preview}>
        <p className={styles.previewLabel}>크루방에서 이렇게 보여요 <span className={ps.muted}>(미리보기 · 저장 전)</span></p>
        <BannerView
          preview
          date={formatDateOnly(now, now)}
          category={category || null}
          leaderName={getUser(data, crew.leaderId)?.name ?? ''}
          name={name.trim() || crew.name}
          intro={intro.trim() || null}
          summary={roomSummary(data, crewId, now)}
        />
      </div>
      </div>
      {errors[FORM_ERROR] && <ErrorBand>{errors[FORM_ERROR]}</ErrorBand>}
      <div className={ps.actions}>
        <Button type="submit" variant="action" size="sm" busy={busy}>
          저장
        </Button>
        <Button size="sm" onClick={() => setOpen(false)} disabled={busy}>
          취소
        </Button>
      </div>
    </form>
  );
}
