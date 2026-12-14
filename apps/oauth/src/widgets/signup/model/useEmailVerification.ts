'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { getApiErrorCode, getRateLimitMessage, minutesToMs } from '@repo/shared/utils';
import { toast } from 'sonner';

import {
  clearCodeRequest,
  readCodeRequest,
  saveCodeRequest,
} from '@/shared/lib/codeRequestStorage';

import { useCheckEmailCode } from './useCheckEmailCode';
import { useSendEmailCode } from './useSendEmailCode';

const RESEND_COOLDOWN_MS = minutesToMs(5);
const STORAGE_KEY = 'email_verification_timestamp';

interface UseEmailVerificationParams {
  /** 인증 시간이 만료돼 코드가 무효해졌을 때 호출됩니다. (입력값 초기화용) */
  onCodeExpired?: () => void;
  /** 새로고침·화면 이동 뒤 쿨다운을 복원할 때, 코드를 받은 이메일(도메인 포함)로 호출됩니다. (이메일 입력칸 복원용) */
  onCodeRequestRestored?: (email: string) => void;
}

/**
 * 회원가입 이메일 인증 상태를 관리합니다.
 * 코드 전송 후 5분 재전송 쿨다운과 코드를 받은 이메일을 localStorage에 남겨 새로고침·학생/선생님 화면 이동에도 유지합니다.
 */
export const useEmailVerification = ({
  onCodeExpired,
  onCodeRequestRestored,
}: UseEmailVerificationParams = {}) => {
  const [codeSent, setCodeSent] = useState(false);
  const [isCodeVerified, setIsCodeVerified] = useState(false);
  const [remainingTime, setRemainingTime] = useState(0);
  // 코드가 틀리거나 만료된 게 아니라 요청 한도·서버 오류로 확인에 실패해, 같은 코드로 다시 확인해 볼 수 있는 상태
  const [canRetryVerify, setCanRetryVerify] = useState(false);

  const hasShownExpiredToast = useRef(false);
  const onCodeExpiredRef = useRef(onCodeExpired);
  onCodeExpiredRef.current = onCodeExpired;
  const onCodeRequestRestoredRef = useRef(onCodeRequestRestored);
  onCodeRequestRestoredRef.current = onCodeRequestRestored;

  useEffect(() => {
    const restored = readCodeRequest(STORAGE_KEY, RESEND_COOLDOWN_MS);
    if (!restored) return;

    onCodeRequestRestoredRef.current?.(restored.email);
    setCodeSent(true);
    setRemainingTime(restored.remainingSeconds);
  }, []);

  useEffect(() => {
    if (remainingTime <= 0) return;

    const timer = setInterval(() => {
      setRemainingTime((prev) => {
        if (prev > 1) return prev - 1;

        clearCodeRequest(STORAGE_KEY);
        setCodeSent(false);
        setCanRetryVerify(false);
        setIsCodeVerified((verified) => {
          if (verified) return verified;

          onCodeExpiredRef.current?.();
          if (!hasShownExpiredToast.current) {
            hasShownExpiredToast.current = true;
            toast.error('인증 시간이 만료되었습니다. 다시 인증해주세요.');
          }
          return false;
        });
        return 0;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [remainingTime]);

  const { mutate: sendEmailCode, isPending: isSendingCode } = useSendEmailCode({
    onSuccess: (_, { email }) => {
      saveCodeRequest(STORAGE_KEY, email);
      setCodeSent(true);
      setRemainingTime(RESEND_COOLDOWN_MS / 1000);
      hasShownExpiredToast.current = false;
      toast.success('인증 코드가 이메일로 전송되었습니다.');
    },
    onError: (error: unknown) => {
      switch (getApiErrorCode(error)) {
        case 400:
          toast.error('이메일 형식을 확인해주세요.');
          break;
        case 409:
          toast.error('이미 해당 이메일을 가진 계정이 존재합니다.');
          break;
        case 429:
          toast.error(getRateLimitMessage(error));
          break;
        default:
          toast.error('인증 코드 전송에 실패했습니다.');
      }
    },
  });

  const { mutate: checkEmailCode, isPending: isVerifyingCode } = useCheckEmailCode({
    onSuccess: () => {
      // 인증을 마치면 재전송할 일이 없으므로, 같은 기기를 쓰는 다음 사람에게 이메일이 복원되지 않게 바로 지웁니다.
      clearCodeRequest(STORAGE_KEY);
      setIsCodeVerified(true);
      setCanRetryVerify(false);
      toast.success('인증 코드가 확인되었습니다.');
    },
    onError: (error: unknown) => {
      setIsCodeVerified(false);
      switch (getApiErrorCode(error)) {
        case 400:
          setCanRetryVerify(false);
          toast.error('인증 코드가 일치하지 않습니다.');
          break;
        case 404:
          setCanRetryVerify(false);
          toast.error('인증 코드가 만료되었거나 존재하지 않습니다.');
          break;
        case 429:
          setCanRetryVerify(true);
          toast.error(getRateLimitMessage(error));
          break;
        default:
          setCanRetryVerify(true);
          toast.error('인증 코드 확인에 실패했습니다.');
      }
    },
  });

  const sendCode = useCallback(
    (email: string) => {
      sendEmailCode({ email });
    },
    [sendEmailCode],
  );

  const verifyCode = useCallback(
    (email: string, code: string) => {
      checkEmailCode({ email, code });
    },
    [checkEmailCode],
  );

  return {
    codeSent,
    isCodeVerified,
    remainingTime,
    isSendingCode,
    isVerifyingCode,
    canRetryVerify,
    canResend: remainingTime === 0,
    sendCode,
    verifyCode,
  };
};
