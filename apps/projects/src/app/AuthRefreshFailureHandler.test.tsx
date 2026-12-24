import { COOKIE_KEYS } from '@repo/shared/constants';
import { axiosInstance } from '@repo/shared/lib';
import { deleteCookie, setCookie } from '@repo/shared/utils';
import {
  HttpResponse,
  apiError,
  apiPath,
  http,
  renderWithProviders,
  screen,
  server,
  waitFor,
} from '@repo/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MyProjectsPage } from '@/views/my-projects';
import { ProjectsPage } from '@/views/projects';

import AuthRefreshFailureHandler from './AuthRefreshFailureHandler';

const ORIGIN = 'http://localhost:3005';

const stubLocation = (pathname: string, search = '') =>
  vi.stubGlobal('location', { href: `${ORIGIN}${pathname}${search}`, pathname, search });

describe('AuthRefreshFailureHandler', () => {
  beforeEach(() => {
    // 로그인 표시 쿠키는 남아 있지만 토큰 갱신은 거절되는 상태
    setCookie(COOKIE_KEYS.LOGGED_IN, '1');
    server.use(
      http.get(apiPath('/v1/students/me/projects'), () => apiError(401, '토큰이 만료되었습니다.')),
      http.post(apiPath('/refresh'), () =>
        HttpResponse.json({ error: 'invalid_grant' }, { status: 401 }),
      ),
    );
  });

  afterEach(() => {
    deleteCookie(COOKIE_KEYS.LOGGED_IN);
  });

  it('내 프로젝트에서 토큰 갱신이 실패하면 목록이 아니라 로그인으로 보내고 /me로 돌아오게 한다', async () => {
    stubLocation('/me');

    renderWithProviders(
      <>
        <AuthRefreshFailureHandler />
        <MyProjectsPage />
      </>,
    );

    await waitFor(() => expect(window.location.href).toBe('/api/login?returnTo=%2Fme'));
  });

  it('보던 화면의 쿼리까지 로그인 후 돌아올 경로에 담는다', async () => {
    stubLocation('/me', '?status=PENDING');
    renderWithProviders(<AuthRefreshFailureHandler />);

    await axiosInstance.get('/v1/students/me/projects').catch(() => undefined);

    expect(window.location.href).toBe('/api/login?returnTo=%2Fme%3Fstatus%3DPENDING');
  });

  describe('공개 목록', () => {
    const refresh = vi.fn();

    beforeEach(() => {
      refresh.mockClear();
      stubLocation('/');
      server.use(
        // 공개 조회까지 401이어도 갱신하지 않는지 보려고 모두 거절한다.
        http.get(apiPath('/v1/public/projects'), () => apiError(401, '토큰이 만료되었습니다.')),
        http.get(apiPath('/v1/public/clubs'), () => apiError(401, '토큰이 만료되었습니다.')),
        http.get(apiPath('/v1/accounts/my'), () => apiError(401, '토큰이 만료되었습니다.')),
        http.get(apiPath('/v1/students/participant-candidates'), () =>
          apiError(401, '토큰이 만료되었습니다.'),
        ),
        http.post(apiPath('/refresh'), () => {
          refresh();
          return HttpResponse.json({ error: 'invalid_grant' }, { status: 401 });
        }),
      );
    });

    it('둘러보기만 할 때는 조회가 401이어도 갱신하거나 로그인으로 보내지 않는다', async () => {
      renderWithProviders(
        <>
          <AuthRefreshFailureHandler />
          <ProjectsPage />
        </>,
      );

      expect(await screen.findByText(/프로젝트를 불러오지 못했습니다/)).toBeInTheDocument();
      expect(refresh).not.toHaveBeenCalled();
      expect(window.location.href).toBe(`${ORIGIN}/`);
    });

    it('프로젝트 신청을 눌러 갱신이 실패하면 로그인으로 보내고 목록으로 돌아오게 한다', async () => {
      const { user } = renderWithProviders(
        <>
          <AuthRefreshFailureHandler />
          <ProjectsPage />
        </>,
      );

      await user.click(screen.getByRole('button', { name: '프로젝트 신청' }));

      await waitFor(() => expect(window.location.href).toBe('/api/login?returnTo=%2F'));
    });
  });
});
