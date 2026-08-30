import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { TaskIdGroup } from '../../../core/sbf/types';

// ============================================================
// MilestoneTimelineView - 상태 전이 / Empty State 단위 테스트 (Task 9.2)
//
// design.md Testing Strategy: 컴포넌트는 상태 전이 예시 위주로 최소화.
// 여기서는 Context 의존성을 mock하여 Empty State 렌더 스모크 테스트만 수행한다.
//   - !isReady            → "파일을 업로드하면 타임라인이 표시됩니다."  (R13.2)
//   - isReady && 빈 트리   → "표시할 데이터가 없습니다."               (R13.2)
// 계층/스케일/레인 등 계산 정확성은 timelineLayout 속성 테스트가 담당한다.
// ============================================================

// useSbfAnalysis를 mock한다. (SbfAnalysisProvider 없이 렌더 시 throw 되므로)
// 각 테스트에서 반환값을 바꿔가며 상태 전이를 검증한다.
const mockUseSbfAnalysis = vi.fn();

vi.mock('../../../context/SbfAnalysisContext', () => ({
  useSbfAnalysis: () => mockUseSbfAnalysis(),
}));

import MilestoneTimelineView from '../MilestoneTimelineView';

/** mock 반환용 기본 컨텍스트 값 생성기 */
function makeCtx(overrides: {
  taskIdGroups?: TaskIdGroup[];
  isReady?: boolean;
}) {
  return {
    taskIdGroups: overrides.taskIdGroups ?? [],
    selectedTaskId: null,
    setSelectedTaskId: vi.fn(),
    selectedGroup: null,
    isReady: overrides.isReady ?? false,
  };
}

describe('MilestoneTimelineView - Empty State (R13.2)', () => {
  beforeEach(() => {
    mockUseSbfAnalysis.mockReset();
    cleanup();
  });

  it('!isReady일 때 파일 업로드 안내 Empty State를 렌더한다', () => {
    // isReady=false → 파일 업로드 전 상태
    mockUseSbfAnalysis.mockReturnValue(makeCtx({ isReady: false }));

    render(<MilestoneTimelineView />);

    expect(
      screen.getByText('파일을 업로드하면 타임라인이 표시됩니다.'),
    ).toBeTruthy();
  });

  it('isReady=true이고 taskIdGroups가 비어 빈 트리이면 데이터 없음 안내를 렌더한다', () => {
    // isReady=true지만 taskIdGroups=[] → buildTimelineHierarchy 결과 빈 트리
    // 필터는 기본(빈) 상태이므로 "표시할 데이터가 없습니다." 분기가 렌더된다.
    mockUseSbfAnalysis.mockReturnValue(
      makeCtx({ isReady: true, taskIdGroups: [] }),
    );

    render(<MilestoneTimelineView />);

    expect(screen.getByText('표시할 데이터가 없습니다.')).toBeTruthy();
    // 파일 업로드 안내(!isReady 분기)는 나타나지 않아야 한다.
    expect(
      screen.queryByText('파일을 업로드하면 타임라인이 표시됩니다.'),
    ).toBeNull();
  });

  it('isReady=true 빈 트리 상태에서도 툴바(전체 펼치기/닫기)는 렌더된다', () => {
    // Empty 상태여도 상단 툴바/필터는 유지된다(상태 전이 진입점 확인).
    mockUseSbfAnalysis.mockReturnValue(
      makeCtx({ isReady: true, taskIdGroups: [] }),
    );

    render(<MilestoneTimelineView />);

    expect(screen.getByText('전체 펼치기')).toBeTruthy();
    expect(screen.getByText('전체 닫기')).toBeTruthy();
  });
});
