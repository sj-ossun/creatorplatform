import { displayName } from '../../domain/profile';
import type { User } from '../../domain/types';
import styles from './Profile.module.css';

/** 프로필 사진이 있으면 사진, 없으면 이름 첫 글자 */
export function Avatar({ user, size = 40, tone = 'peach' }: { user: Pick<User, 'name' | 'nickname' | 'avatar'>; size?: number; tone?: 'peach' | 'ink' }) {
  const name = displayName(user);
  return (
    <span className={styles.av} data-tone={tone} style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }} aria-hidden="true">
      {user.avatar ? <img src={user.avatar} alt="" /> : name[0]}
    </span>
  );
}
