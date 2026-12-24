'use client';

import { useEffect } from 'react';

import { setAuthRefreshFailureHandler } from '@repo/shared/lib';

import { startLogin } from '@/shared/lib';

/**
 * 토큰 갱신에 실패하면 보던 화면으로 돌아오는 로그인을 시작하게 한다.
 * projects의 `/`는 비로그인으로도 보는 공개 목록이라, 기본 동작대로 `/`로 보내면 로그인으로 이어지지 않는다.
 * 공개 조회는 skipAuthRefresh로 갱신하지 않으므로 비로그인으로 둘러볼 때는 실행되지 않는다.
 */
const AuthRefreshFailureHandler = () => {
  useEffect(() => setAuthRefreshFailureHandler(() => startLogin()), []);

  return null;
};

export default AuthRefreshFailureHandler;
