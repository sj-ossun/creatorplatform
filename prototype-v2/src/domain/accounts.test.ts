import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { canOpen } from '../state/routes';
import {
  accountRows,
  approveSignup,
  cancelRegistration,
  completeSignup,
  googleBadge,
  googleSignIn,
  hasUnseenApproval,
  markApprovalSeen,
  pendingSignups,
  registerEmails,
  rejectSignup,
  type SignupInput,
} from './accounts';
import { canUseBoard } from './board';
import type { CommandResult } from './commands';
import { inboxFor } from './inbox';
import { recipientsOf, respondOffer, sendOffer, type OfferInput } from './offers';
import { getCrew, getUser } from './queries';
import type { AppData } from './types';

// 2026-12-08 견본 15: 구글 로그인 · 가입 마무리 · 승인 대기 · 크루 관리 · 동의하고 수락
const T0 = '2026-11-09T01:00:00.000Z';
const DAY = 86_400_000;
const at = (d: number) => new Date(new Date(T0).getTime() + d * DAY).toISOString();
const must = <T,>(r: CommandResult<T>) => {
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r;
};
const u = (d: AppData, id: string) => getUser(d, id)!;
const signup = (email: string, over: Partial<SignupInput> = {}): SignupInput => ({
  email,
  name: '새봄',
  phone: '010-1234-5678',
  age14: true,
  terms: true,
  privacy: true,
  submissionUse: true,
  ...over,
});

describe('구글 로그인 갈래', () => {
  it('가입한 계정은 바로 로그인, 처음 보는 이메일은 가입 마무리, 거절된 계정은 막힘', () => {
    const d = createSeed(T0);
    expect(googleSignIn(d, 'MINJI.creator@gmail.com ').kind).toBe('login');
    expect(googleSignIn(d, 'hayun.vlog@gmail.com').kind).toBe('login'); // 승인 대기도 로그인은 된다(흐린 홈)
    const reg = must(registerEmails(d, 'user-seoyeon', { emails: 'dahye.food@gmail.com', crewId: 'crew-food', role: 'member' }, T0)).data;
    const fin = googleSignIn(reg, 'dahye.food@gmail.com');
    expect(fin.kind === 'finish' && fin.registration?.crewId).toBe('crew-food');
    expect(googleSignIn(d, 'new.creator@gmail.com')).toMatchObject({ kind: 'finish' });
    expect(googleSignIn(d, 'not-an-email').kind).toBe('invalid');
    expect(googleBadge(d, 'minji.creator@gmail.com')).toBe('joined');
    expect(googleBadge(reg, 'dahye.food@gmail.com')).toBe('registered');
    expect(googleBadge(d, 'hayun.vlog@gmail.com')).toBe('pending');
  });
});

describe('가입 마무리', () => {
  it('필수 동의 4개(제출물 활용 포함)·이름·휴대폰이 없으면 저장하지 않음', () => {
    const d = createSeed(T0);
    const r = completeSignup(d, signup('new.creator@gmail.com', { submissionUse: false, name: ' ', phone: '12' }), T0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['consents', 'name', 'phone']);
  });

  it('미리 등록된 이메일은 승인 없이 그 크루·역할로 바로 들어감', () => {
    const d = must(registerEmails(createSeed(T0), 'user-seoyeon', { emails: 'dahye.food@gmail.com', crewId: 'crew-food', role: 'member' }, T0)).data;
    const r = must(completeSignup(d, signup('dahye.food@gmail.com'), T0));
    expect(r.value).toMatchObject({ status: 'active', crewId: 'crew-food', role: 'member' });
    expect(getCrew(r.data, 'crew-food')!.memberIds).toContain(r.value.id);
    expect(pendingSignups(r.data).map((x) => x.id)).not.toContain(r.value.id);
  });

  it('등록 안 된 이메일은 승인 대기: 홈·로그인 말고는 열 수 없고 게시판도 못 씀, 운영자 알림', () => {
    const d0 = createSeed(T0);
    const r = must(completeSignup(d0, signup('new.creator@gmail.com'), T0));
    const d = r.data;
    const me = u(d, r.value.id);
    expect(me.status).toBe('pending');
    expect(me.crewId).toBeNull();
    expect(canOpen(d, me, { screen: 'home' })).toBe(true);
    expect(canOpen(d, me, { screen: 'board' })).toBe(false);
    expect(canOpen(d, me, { screen: 'inbox' })).toBe(false);
    expect(canUseBoard(me)).toBe(false);
    expect(inboxFor(d, u(d, 'user-seoyeon'), at(0.1)).some((i) => i.kind === 'signup' && i.text.includes('새봄'))).toBe(true);
    // 같은 이메일로 다시 가입할 수 없다
    expect(completeSignup(d, signup('new.creator@gmail.com'), T0).ok).toBe(false);
  });
});

describe('운영자 승인·거절', () => {
  it('크루·역할을 골라 승인하면 바로 이용, 승인 안내는 한 번만', () => {
    let d = createSeed(T0);
    expect(approveSignup(d, 'user-seoyeon', 'user-hayun', { crewId: '', role: 'member' }, T0).ok).toBe(false);
    expect(approveSignup(d, 'user-jihun', 'user-hayun', { crewId: 'crew-food', role: 'member' }, T0).ok).toBe(false);
    d = must(approveSignup(d, 'user-seoyeon', 'user-hayun', { crewId: 'crew-food', role: 'member' }, T0)).data;
    const me = u(d, 'user-hayun');
    expect(me).toMatchObject({ status: 'active', crewId: 'crew-food', role: 'member', approvedBy: 'user-seoyeon' });
    expect(getCrew(d, 'crew-food')!.memberIds).toContain('user-hayun');
    expect(canOpen(d, me, { screen: 'board' })).toBe(true);
    expect(hasUnseenApproval(me)).toBe(true);
    d = markApprovalSeen(d, 'user-hayun', at(0.1));
    expect(hasUnseenApproval(u(d, 'user-hayun'))).toBe(false);
  });

  it('크루에 이미 크루장이 있으면 크루장으로 승인할 수 없음', () => {
    const d = createSeed(T0);
    const r = approveSignup(d, 'user-seoyeon', 'user-hayun', { crewId: 'crew-food', role: 'leader' }, T0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.role).toContain('지훈');
    expect(u(d, 'user-hayun').status).toBe('pending');
  });

  it('거절하면 다시 로그인해도 "이용할 수 없는 계정"', () => {
    const d = must(rejectSignup(createSeed(T0), 'user-seoyeon', 'user-hayun', T0)).data;
    expect(googleSignIn(d, 'hayun.vlog@gmail.com').kind).toBe('rejected');
    expect(googleBadge(d, 'hayun.vlog@gmail.com')).toBe('rejected');
    expect(accountRows(d, u(d, 'user-seoyeon')).filter((r) => r.status === 'rejected')).toHaveLength(1);
    expect(rejectSignup(d, 'user-seoyeon', 'user-hayun', T0).ok).toBe(false);
  });
});

describe('미리 등록', () => {
  it('형식 오류·이미 가입/등록·크루장 중복을 막고, 등록하면 가입 대기 목록에 보임', () => {
    const d = createSeed(T0);
    const admin = 'user-seoyeon';
    expect(registerEmails(d, admin, { emails: '', crewId: 'crew-food', role: 'member' }, T0).ok).toBe(false);
    expect(registerEmails(d, admin, { emails: 'bad-email', crewId: 'crew-food', role: 'member' }, T0).ok).toBe(false);
    expect(registerEmails(d, admin, { emails: 'minji.creator@gmail.com', crewId: 'crew-food', role: 'member' }, T0).ok).toBe(false);
    expect(registerEmails(d, admin, { emails: 'x.leader@gmail.com', crewId: 'crew-food', role: 'leader' }, T0).ok).toBe(false);
    expect(registerEmails(d, 'user-jihun', { emails: 'a@gmail.com', crewId: 'crew-food', role: 'member' }, T0).ok).toBe(false);
    const r = must(registerEmails(d, admin, { emails: 'a.creator@gmail.com\nB.creator@gmail.com\n\na.creator@gmail.com', crewId: 'crew-beauty', role: 'member' }, T0));
    expect(r.value.map((x) => x.email)).toEqual(['a.creator@gmail.com', 'b.creator@gmail.com']);
    const waiting = accountRows(r.data, u(r.data, admin), 'crew-beauty').filter((x) => x.status === 'waiting');
    expect(waiting.map((x) => x.email)).toEqual(expect.arrayContaining(['a.creator@gmail.com', 'b.creator@gmail.com']));
    // 등록 취소하면 그 이메일은 다시 가입 마무리 → 승인 대기
    const c = must(cancelRegistration(r.data, admin, r.value[0].id, T0));
    const s = must(completeSignup(c.data, signup('a.creator@gmail.com'), T0));
    expect(s.value.status).toBe('pending');
  });
});

describe('광고 제안 동의하고 수락', () => {
  it('크루원은 정보 제공 동의 없이 수락할 수 없고, 동의 시각이 남음. 거절은 동의 없이 가능', () => {
    const base: OfferInput = {
      brand: '브랜드',
      product: '제품',
      category: '푸드',
      description: '설명',
      format: 'ad',
      price: '150,000',
      uploadOn: '2026-11-30',
      note: '',
      internalMemo: '',
      recipientType: 'member',
      recipientIds: ['user-minji', 'user-junho'],
    };
    const o = must(sendOffer(createSeed(T0), 'user-seoyeon', base, T0));
    const recs = recipientsOf(o.data, o.value.id);
    const minji = recs.find((r) => r.userId === 'user-minji')!.id;
    const junho = recs.find((r) => r.userId === 'user-junho')!.id;
    expect(respondOffer(o.data, 'user-minji', minji, { response: 'accepted' }, at(0.1)).ok).toBe(false);
    const ok = must(respondOffer(o.data, 'user-minji', minji, { response: 'accepted', brandConsent: true }, at(0.1)));
    expect(recipientsOf(ok.data, o.value.id).find((r) => r.id === minji)!.brandConsentAt).toBe(at(0.1));
    expect(respondOffer(ok.data, 'user-junho', junho, { response: 'declined', reason: 'schedule' }, at(0.2)).ok).toBe(true);
  });
});
