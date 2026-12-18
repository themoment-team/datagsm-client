import { EMAIL_DOMAIN } from '@repo/shared/constants';

interface StoredCodeRequest {
  email: string;
  sentAt: number;
}

export interface RestoredCodeRequest {
  /** 코드를 받은 이메일(도메인 포함) */
  email: string;
  remainingSeconds: number;
}

const isStoredCodeRequest = (value: unknown): value is StoredCodeRequest =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as StoredCodeRequest).email === 'string' &&
  (value as StoredCodeRequest).email.length > 0 &&
  typeof (value as StoredCodeRequest).sentAt === 'number';

/**
 * 인증 코드를 보낸 이메일과 시각을 저장합니다.
 * 코드는 보낸 이메일에만 유효하므로, 쿨다운을 복원할 때 이메일도 함께 복원할 수 있게 둘을 같이 남깁니다.
 */
export const saveCodeRequest = (key: string, email: string) => {
  const value: StoredCodeRequest = { email, sentAt: Date.now() };
  localStorage.setItem(key, JSON.stringify(value));
};

/**
 * 쿨다운이 남은 코드 요청을 읽습니다.
 * 쿨다운이 끝났거나 이메일 없이 시각만 저장된 이전 형식이면 지우고 null을 돌려줍니다.
 * 이메일 없이 쿨다운만 복원하면 이메일 칸은 비어 있는 채로 잠기고, 확인 요청이 빈 이메일로 나가 인증을 마칠 수 없습니다.
 */
export const readCodeRequest = (key: string, cooldownMs: number): RestoredCodeRequest | null => {
  const raw = localStorage.getItem(key);
  if (!raw) return null;

  let stored: unknown;
  try {
    stored = JSON.parse(raw);
  } catch {
    stored = null;
  }

  if (!isStoredCodeRequest(stored)) {
    localStorage.removeItem(key);
    return null;
  }

  const elapsed = Date.now() - stored.sentAt;
  // sentAt이 Infinity면 elapsed가 유한하지 않아 카운트다운이 끝나지 않으므로 깨진 값으로 보고 지웁니다.
  if (!Number.isFinite(elapsed) || elapsed >= cooldownMs) {
    localStorage.removeItem(key);
    return null;
  }

  // 기기 시각이 앞당겨진 상태에서 보냈다가 되돌아오면 elapsed가 음수가 되므로, 남은 시간은 쿨다운을 넘지 않게 합니다.
  return {
    email: stored.email,
    remainingSeconds: Math.min(
      Math.ceil((cooldownMs - elapsed) / 1000),
      Math.ceil(cooldownMs / 1000),
    ),
  };
};

export const clearCodeRequest = (key: string) => {
  localStorage.removeItem(key);
};

/** 이메일 입력칸은 도메인을 따로 보여 주므로, 복원할 때 도메인을 뗀 아이디만 넣습니다. */
export const toEmailInputValue = (email: string) =>
  email.endsWith(EMAIL_DOMAIN) ? email.slice(0, -EMAIL_DOMAIN.length) : email;
