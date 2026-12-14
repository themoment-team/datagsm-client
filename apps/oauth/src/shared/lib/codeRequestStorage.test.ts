import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearCodeRequest,
  readCodeRequest,
  saveCodeRequest,
  toEmailInputValue,
} from './codeRequestStorage';

const KEY = 'test_code_request';
const COOLDOWN_MS = 5 * 60 * 1000;

describe('codeRequestStorage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('저장한 이메일과 남은 쿨다운을 읽는다', () => {
    saveCodeRequest(KEY, 't001@gsm.hs.kr');
    vi.advanceTimersByTime(2 * 60 * 1000);

    expect(readCodeRequest(KEY, COOLDOWN_MS)).toEqual({
      email: 't001@gsm.hs.kr',
      remainingSeconds: 180,
    });
  });

  it('쿨다운이 끝났으면 기록을 지우고 null을 돌려준다', () => {
    saveCodeRequest(KEY, 't001@gsm.hs.kr');
    vi.advanceTimersByTime(COOLDOWN_MS);

    expect(readCodeRequest(KEY, COOLDOWN_MS)).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it.each([
    ['시각만 저장된 이전 형식', String(Date.now())],
    ['JSON이 아닌 값', 'not-json'],
    ['이메일이 빈 값', JSON.stringify({ email: '', sentAt: Date.now() })],
    ['보낸 시각이 Infinity인 값', '{"email":"t001@gsm.hs.kr","sentAt":1e999}'],
  ])('%s이면 기록을 지우고 null을 돌려준다', (_, value) => {
    localStorage.setItem(KEY, value);

    expect(readCodeRequest(KEY, COOLDOWN_MS)).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('보낸 시각이 현재보다 미래여도 남은 시간은 쿨다운을 넘지 않는다', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ email: 't001@gsm.hs.kr', sentAt: Date.now() + 60 * 60 * 1000 }),
    );

    expect(readCodeRequest(KEY, COOLDOWN_MS)).toEqual({
      email: 't001@gsm.hs.kr',
      remainingSeconds: 300,
    });
  });

  it('기록을 지운다', () => {
    saveCodeRequest(KEY, 't001@gsm.hs.kr');

    clearCodeRequest(KEY);

    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it.each([
    ['t001@gsm.hs.kr', 't001'],
    ['t001', 't001'],
  ])('입력칸에는 %s의 도메인을 뗀 %s를 넣는다', (email, expected) => {
    expect(toEmailInputValue(email)).toBe(expected);
  });
});
