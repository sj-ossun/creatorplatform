import { FORM_ERROR, type CommandResult } from './commands';
import { getUser } from './queries';
import type { AppData, Instant, User } from './types';

/**
 * 견본 21 9차: 프로필 설정 (닉네임 · 프로필 사진 · 채널).
 * 본인만 고친다. 계정 이름(name)은 운영팀이 관리하므로 여기서 바꾸지 않는다.
 */
export const PROFILE_ERR = {
  notAllowed: '내 프로필만 고칠 수 있어요.',
  nicknameShort: '닉네임은 2자 이상 적어 주세요.',
  nicknameLong: '닉네임은 12자까지 적을 수 있어요.',
  channelLong: '채널 이름은 40자까지 적을 수 있어요.',
  platform: '채널 종류를 골라 주세요.',
  avatar: '사진을 읽지 못했어요. JPG·PNG 사진으로 다시 골라 주세요.',
} as const;

export const CHANNEL_PLATFORMS = ['유튜브', '인스타그램', '틱톡', '블로그', '기타'] as const;
/** 줄인 사진 data URL 최대 길이 (약 150KB) */
export const AVATAR_MAX = 200_000;

/** 화면에 보일 이름: 닉네임이 있으면 닉네임 */
export function displayName(u: Pick<User, 'name' | 'nickname'>): string {
  return u.nickname || u.name;
}

/** '유튜브 · 채널 이름' → { platform, name } */
export function splitChannel(channel?: string): { platform: string; name: string } {
  if (!channel) return { platform: '', name: '' };
  const [platform, ...rest] = channel.split(' · ');
  return rest.length ? { platform, name: rest.join(' · ') } : { platform: '', name: platform };
}

export interface ProfileInput {
  nickname: string;
  platform: string;
  channelName: string;
  /** undefined = 그대로, null = 사진 지우기, 문자열 = 새 사진 */
  avatar?: string | null;
}

export function updateProfile(data: AppData, actorId: string, input: ProfileInput, now: Instant): CommandResult<User> {
  const actor = getUser(data, actorId);
  if (!actor || actor.status === 'pending' || actor.status === 'rejected' || actor.endedAt) return { ok: false, errors: { [FORM_ERROR]: PROFILE_ERR.notAllowed } };
  const errors: Record<string, string> = {};
  const nickname = input.nickname.trim();
  if (nickname && nickname.length < 2) errors.nickname = PROFILE_ERR.nicknameShort;
  else if (nickname.length > 12) errors.nickname = PROFILE_ERR.nicknameLong;
  const channelName = input.channelName.trim();
  if (channelName.length > 40) errors.channelName = PROFILE_ERR.channelLong;
  if (channelName && !(CHANNEL_PLATFORMS as readonly string[]).includes(input.platform)) errors.platform = PROFILE_ERR.platform;
  if (typeof input.avatar === 'string' && (!/^data:image\/(jpeg|png);base64,/.test(input.avatar) || input.avatar.length > AVATAR_MAX)) errors.avatar = PROFILE_ERR.avatar;
  if (Object.keys(errors).length) return { ok: false, errors };
  const { nickname: _n, channel: _c, avatar: _a, ...rest } = actor;
  const avatar = input.avatar === undefined ? actor.avatar : input.avatar ?? undefined;
  const updated: User = {
    ...rest,
    ...(nickname && nickname !== actor.name ? { nickname } : {}),
    ...(channelName ? { channel: `${input.platform} · ${channelName}` } : {}),
    ...(avatar ? { avatar } : {}),
  };
  void now;
  return { ok: true, data: { ...data, users: data.users.map((u) => (u.id === actor.id ? updated : u)) }, value: updated };
}
