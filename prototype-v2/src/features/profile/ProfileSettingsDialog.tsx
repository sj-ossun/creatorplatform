import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button/Button';
import { ErrorBand, Field } from '../../components/Field/Field';
import { FORM_ERROR } from '../../domain/commands';
import { CHANNEL_PLATFORMS, splitChannel, updateProfile } from '../../domain/profile';
import { useStore } from '../../state/AppStore';
import { Avatar } from './Avatar';
import styles from './Profile.module.css';

/** 고른 사진을 가운데 기준 정사각형 256px JPEG로 줄인다 (브라우저 저장 공간을 아끼려고) */
function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('read'));
    };
    img.src = url;
  });
}

export function ProfileSettingsDialog({ onClose }: { onClose: () => void }) {
  const { user, execute, busy } = useStore();
  const ch = splitChannel(user.channel);
  const [nickname, setNickname] = useState(user.nickname ?? '');
  const [platform, setPlatform] = useState(ch.platform || '유튜브');
  const [channelName, setChannelName] = useState(ch.name);
  const [avatar, setAvatar] = useState<string | null | undefined>(undefined);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const boxRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const back = useRef<Element | null>(null);
  useEffect(() => {
    back.current = document.activeElement;
    boxRef.current?.querySelector<HTMLInputElement>('input[type="text"], input:not([type])')?.focus();
    return () => {
      const el = back.current;
      if (el instanceof HTMLElement && document.contains(el)) el.focus();
    };
  }, []);
  const shown = avatar === undefined ? user.avatar : avatar ?? undefined;
  const preview = { name: user.name, nickname: nickname.trim() || undefined, avatar: shown };
  return (
    <div className={styles.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={boxRef} className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="pf-title" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <h2 id="pf-title" className={styles.title}>
          프로필 설정
        </h2>
        <form
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            const out = await execute((d) => updateProfile(d, user.id, { nickname, platform, channelName, avatar }, new Date().toISOString()), () => '프로필을 저장했어요.');
            if (out.status === 'saved') return onClose();
            if (out.status === 'invalid') setErrors(out.errors);
          }}
        >
          {errors[FORM_ERROR] && <ErrorBand>{errors[FORM_ERROR]}</ErrorBand>}
          <div className={styles.photoRow}>
            <Avatar user={preview} size={88} tone="ink" />
            <div className={styles.photoTools}>
              <b>프로필 사진</b>
              <span className={styles.muted}>JPG·PNG. 가운데를 정사각형으로 잘라 작게 줄여 저장해요.</span>
              <span className={styles.btns}>
                <Button size="sm" onClick={() => fileRef.current?.click()}>
                  {shown ? '사진 바꾸기' : '사진 올리기'}
                </Button>
                {shown && (
                  <Button size="sm" variant="quiet" onClick={() => setAvatar(null)}>
                    사진 지우기
                  </Button>
                )}
              </span>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png"
                className="sr-only"
                aria-label="프로필 사진 고르기"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    setAvatar(await shrinkImage(f));
                    setErrors((x) => ({ ...x, avatar: '' }));
                  } catch {
                    setErrors((x) => ({ ...x, avatar: '사진을 읽지 못했어요. JPG·PNG 사진으로 다시 골라 주세요.' }));
                  }
                }}
              />
              {errors.avatar && <p className={styles.err}>{errors.avatar}</p>}
            </div>
          </div>
          <Field label="닉네임" optional help={`비워 두면 계정 이름 '${user.name}'(으)로 보여요. 2~12자.`} error={errors.nickname}>
            {(p) => <input {...p} type="text" value={nickname} maxLength={12} placeholder={user.name} onChange={(e) => setNickname(e.target.value)} />}
          </Field>
          <div className={styles.two}>
            <Field label="채널 종류" error={errors.platform}>
              {(p) => (
                <select {...p} value={platform} onChange={(e) => setPlatform(e.target.value)}>
                  {CHANNEL_PLATFORMS.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="채널 이름" optional error={errors.channelName}>
              {(p) => <input {...p} type="text" value={channelName} maxLength={40} placeholder="예: 지훈의 맛집탐방" onChange={(e) => setChannelName(e.target.value)} />}
            </Field>
          </div>
          <p className={styles.muted}>계정 이름 · 크루 · 역할은 운영팀이 관리해요. 바꾸려면 운영팀에 문의해 주세요.</p>
          <div className={styles.actions}>
            <Button type="button" onClick={onClose}>
              취소
            </Button>
            <Button type="submit" variant="strong" busy={busy}>
              프로필 저장
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
