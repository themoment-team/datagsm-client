'use client';

import { useEffect, useState } from 'react';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import { useURLFilters } from '@repo/shared/hooks';
import type { BaseApiResponse, MyProject } from '@repo/shared/types';
import { Button, PageHeader, Skeleton } from '@repo/shared/ui';
import { cn } from '@repo/shared/utils';
import { LayoutGrid, Plus } from 'lucide-react';

import {
  type MyProjectAction,
  PROJECT_REQUEST_STATUS_FILTER_OPTIONS,
  excludeSupersededRejectedRequests,
  getMyProjectDisplay,
  getMyProjectKey,
  parseProjectRequestStatus,
} from '@/entities/project';
import { getIsAuthenticated, startLogin } from '@/shared/lib';
import { MyProjectCard } from '@/widgets/my-project';
import { ProjectFormDialog } from '@/widgets/project-form';

import { useGetMyProjects } from '../../model/useGetMyProjects';

const GRID_CLASS = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3';

const MyProjectsPage = () => {
  const searchParams = useSearchParams();
  const { updateURL } = useURLFilters<{ status: string }>();

  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    if (getIsAuthenticated()) {
      setAuthorized(true);
    } else {
      startLogin('/me');
    }
  }, []);

  const requestStatus = parseProjectRequestStatus(searchParams.get('status'));
  // 알 수 없는 값은 전체로 조회하므로 강조할 필터도 같은 기준으로 고른다.
  const status = requestStatus ?? 'all';

  const { data, isLoading, isError, error } = useGetMyProjects(requestStatus, {
    enabled: authorized,
  });
  // 재신청이 승인된 프로젝트의 이전 거절 신청은 숨긴다. 상태 필터는 서버에서 걸러져
  // "거절" 필터 응답에는 등록된 프로젝트가 없으므로, 그때만 전체 목록을 함께 받아 비교한다.
  const needsAllProjects = requestStatus === 'REJECTED';
  const { data: allData, isLoading: isAllLoading } = useGetMyProjects(undefined, {
    enabled: authorized && needsAllProjects,
  });
  const projects = excludeSupersededRejectedRequests(
    data?.data.projects ?? [],
    needsAllProjects ? allData?.data.projects : undefined,
  );
  // 403(학생 정보 미연결)처럼 서버가 이유를 내려 주면 그 문구를 그대로 보여 준다.
  const errorMessage =
    (error as { response?: { data?: BaseApiResponse } } | null)?.response?.data?.message ||
    '프로젝트를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';

  const [formOpen, setFormOpen] = useState(false);
  // 카드에서 누른 동작(수정 신청·재신청)을 함께 둬서 폼의 문구와 요청 방식을 그 동작으로 정한다.
  const [editing, setEditing] = useState<{ project: MyProject; action: MyProjectAction } | null>(
    null,
  );

  const handleCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const handleEdit = (project: MyProject) => {
    const { action } = getMyProjectDisplay(project);
    // 신규 신청은 고치거나 취소하는 API가 없어, 심사 중에 폼으로 다시 내면 신청이 하나 더 생긴다.
    if (!action) return;

    setEditing({ project, action });
    setFormOpen(true);
  };

  if (!authorized) return null;

  return (
    <div className={cn('bg-background min-h-[calc(100vh-3.5rem)]')}>
      <main className={cn('container mx-auto px-4 py-8')}>
        <PageHeader
          breadcrumb="DATAGSM / PROJECTS"
          title="내 프로젝트"
          action={
            <div className={cn('flex items-center gap-2')}>
              <Button variant="outline" asChild className={cn('gap-1.5')}>
                <Link href="/">
                  <LayoutGrid className={cn('h-4 w-4')} />
                  전체 프로젝트
                </Link>
              </Button>
              <Button onClick={handleCreate} className={cn('gap-1.5')}>
                <Plus className={cn('h-4 w-4')} />
                프로젝트 신청
              </Button>
            </div>
          }
        />

        <div className={cn('mb-6 flex flex-wrap gap-2')}>
          {PROJECT_REQUEST_STATUS_FILTER_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={status === option.value}
              onClick={() => updateURL({ status: option.value })}
              className={cn(
                'border-foreground border px-3 py-1 font-mono text-xs uppercase tracking-widest transition-colors',
                status === option.value
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        {isLoading || (needsAllProjects && isAllLoading) ? (
          <div className={cn(GRID_CLASS)}>
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className={cn('border-foreground h-40 border-2')} />
            ))}
          </div>
        ) : isError ? (
          <div
            className={cn(
              'border-foreground text-muted-foreground flex h-40 items-center justify-center border-2 border-dashed font-mono text-sm',
            )}
          >
            {errorMessage}
          </div>
        ) : projects.length === 0 ? (
          <div
            className={cn(
              'border-foreground text-muted-foreground flex h-40 items-center justify-center border-2 border-dashed font-mono text-sm',
            )}
          >
            신청하거나 참여 중인 프로젝트가 없습니다.
          </div>
        ) : (
          <div className={cn(GRID_CLASS)}>
            {projects.map((project) => (
              <MyProjectCard key={getMyProjectKey(project)} project={project} onEdit={handleEdit} />
            ))}
          </div>
        )}
      </main>

      <ProjectFormDialog
        mode={editing?.action ?? 'create'}
        initial={editing?.project}
        projectId={editing?.project.projectId}
        open={formOpen}
        onOpenChange={setFormOpen}
      />
    </div>
  );
};

export default MyProjectsPage;
