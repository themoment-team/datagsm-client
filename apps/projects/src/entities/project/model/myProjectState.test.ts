import type { MyProject } from '@repo/shared/types';
import { describe, expect, it } from 'vitest';

import {
  excludeSupersededRejectedRequests,
  getMyProjectDisplay,
  getMyProjectKey,
} from './myProjectState';

const buildProject = (override: Partial<MyProject>): MyProject => ({
  projectId: null,
  requestId: null,
  requestStatus: 'PENDING',
  rejectReason: null,
  role: 'OWNER',
  name: '테스트 프로젝트',
  description: '설명',
  startYear: 2024,
  endYear: null,
  status: null,
  categories: [],
  iconUrl: null,
  iconKey: null,
  deploymentUrl: null,
  club: null,
  participants: [],
  repositories: [],
  techStacks: [],
  ...override,
});

describe('getMyProjectDisplay', () => {
  it('승인 완료는 등록된 프로젝트로 표시한다', () => {
    const display = getMyProjectDisplay(
      buildProject({ projectId: 10, requestId: null, requestStatus: 'ACCEPTED' }),
    );

    expect(display.kind).toBe('REGISTERED');
    expect(display.isRegistered).toBe(true);
    expect(display.showRejectReason).toBe(false);
  });

  it('승인본의 수정 심사 중은 수정안 기준임을 안내한다', () => {
    const display = getMyProjectDisplay(
      buildProject({ projectId: 10, requestId: 20, requestStatus: 'PENDING' }),
    );

    expect(display.kind).toBe('EDIT_PENDING');
    expect(display.isRegistered).toBe(true);
    expect(display.notice).toContain('수정안');
  });

  it('승인본의 수정이 거절돼도 프로젝트는 유효한 등록 상태로 본다', () => {
    const display = getMyProjectDisplay(
      buildProject({
        projectId: 10,
        requestId: 20,
        requestStatus: 'REJECTED',
        rejectReason: '리포지토리 링크가 유효하지 않습니다',
      }),
    );

    expect(display.kind).toBe('EDIT_REJECTED');
    expect(display.isRegistered).toBe(true);
    expect(display.badgeVariant).toBe('default');
    expect(display.showRejectReason).toBe(true);
  });

  it('신규 신청 심사 중은 등록 전 상태로 본다', () => {
    const display = getMyProjectDisplay(
      buildProject({ projectId: null, requestId: 20, requestStatus: 'PENDING' }),
    );

    expect(display.kind).toBe('REQUEST_PENDING');
    expect(display.isRegistered).toBe(false);
    expect(display.showRejectReason).toBe(false);
  });

  it('신규 신청 거절은 등록이 무산된 상태로 표시한다', () => {
    const display = getMyProjectDisplay(
      buildProject({
        projectId: null,
        requestId: 20,
        requestStatus: 'REJECTED',
        rejectReason: '설명이 부족합니다',
      }),
    );

    expect(display.kind).toBe('REQUEST_REJECTED');
    expect(display.isRegistered).toBe(false);
    expect(display.badgeVariant).toBe('destructive');
    expect(display.showRejectReason).toBe(true);
  });

  it('등록된 프로젝트는 심사 상태와 관계없이 수정 신청할 수 있다', () => {
    const projects = [
      buildProject({ projectId: 10, requestId: null, requestStatus: 'ACCEPTED' }),
      buildProject({ projectId: 10, requestId: 20, requestStatus: 'PENDING' }),
      buildProject({ projectId: 10, requestId: 20, requestStatus: 'REJECTED' }),
    ];

    expect(projects.map((project) => getMyProjectDisplay(project).action)).toEqual([
      'edit',
      'edit',
      'edit',
    ]);
  });

  it('심사 중인 신규 신청은 고칠 수 없고 심사가 끝나기 전에는 수정할 수 없다고 안내한다', () => {
    const display = getMyProjectDisplay(
      buildProject({ projectId: null, requestId: 20, requestStatus: 'PENDING' }),
    );

    expect(display.action).toBeNull();
    expect(display.notice).toContain('수정할 수 없습니다');
  });

  it('거절된 신규 신청은 수정 신청이 아니라 재신청으로 다시 낸다', () => {
    const display = getMyProjectDisplay(
      buildProject({ projectId: null, requestId: 20, requestStatus: 'REJECTED' }),
    );

    expect(display.action).toBe('reapply');
  });
});

describe('getMyProjectKey', () => {
  it('신규 신청의 requestId와 등록된 프로젝트의 projectId가 같아도 key가 겹치지 않는다', () => {
    const newRequest = buildProject({ projectId: null, requestId: 3, requestStatus: 'PENDING' });
    const registered = buildProject({ projectId: 3, requestId: null, requestStatus: 'ACCEPTED' });

    expect(getMyProjectKey(newRequest)).not.toBe(getMyProjectKey(registered));
  });

  it('등록된 프로젝트는 수정 신청이 생겨도 같은 key를 유지한다', () => {
    const registered = buildProject({ projectId: 10, requestId: null, requestStatus: 'ACCEPTED' });
    const editPending = buildProject({ projectId: 10, requestId: 20, requestStatus: 'PENDING' });

    expect(getMyProjectKey(editPending)).toBe(getMyProjectKey(registered));
  });
});

describe('excludeSupersededRejectedRequests', () => {
  const rejectedRequest = buildProject({
    projectId: null,
    requestId: 3,
    requestStatus: 'REJECTED',
    name: 'DataGSM',
  });
  const registered = buildProject({
    projectId: 10,
    requestId: null,
    requestStatus: 'ACCEPTED',
    name: 'DataGSM',
  });

  it('재신청이 승인되어 같은 이름의 프로젝트가 등록되면 이전 거절 신청을 뺀다', () => {
    expect(excludeSupersededRejectedRequests([rejectedRequest, registered])).toEqual([registered]);
  });

  it('이름 앞뒤 공백은 무시하고 비교한다', () => {
    const spaced = { ...rejectedRequest, name: ' DataGSM ' };

    expect(excludeSupersededRejectedRequests([spaced, registered])).toEqual([registered]);
  });

  it('수정 심사 중이거나 수정이 거절된 등록 프로젝트도 등록된 것으로 본다', () => {
    const editRejected = { ...registered, requestId: 20, requestStatus: 'REJECTED' as const };

    expect(excludeSupersededRejectedRequests([rejectedRequest, editRejected])).toEqual([
      editRejected,
    ]);
  });

  it('같은 이름의 등록된 프로젝트가 없으면 거절 신청을 그대로 둔다', () => {
    const otherRegistered = { ...registered, name: '다른 프로젝트' };
    const projects = [rejectedRequest, otherRegistered];

    expect(excludeSupersededRejectedRequests(projects)).toEqual(projects);
  });

  it('같은 이름이어도 심사 중인 신규 신청은 빼지 않는다', () => {
    const pendingRequest = { ...rejectedRequest, requestStatus: 'PENDING' as const };
    const projects = [pendingRequest, registered];

    expect(excludeSupersededRejectedRequests(projects)).toEqual(projects);
  });

  it('필터된 목록에 등록된 프로젝트가 없어도 전체 목록 기준으로 거절 신청을 뺀다', () => {
    const otherRejected = { ...rejectedRequest, requestId: 4, name: '다른 프로젝트' };

    expect(
      excludeSupersededRejectedRequests(
        [rejectedRequest, otherRejected],
        [rejectedRequest, otherRejected, registered],
      ),
    ).toEqual([otherRejected]);
  });
});
