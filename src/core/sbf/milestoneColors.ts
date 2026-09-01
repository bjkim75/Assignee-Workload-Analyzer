// ===== 공용 Milestone 색상/컬럼 매핑 모듈 =====
//
// 도메인 칸반보드(DomainKanbanView)와 Milestone Timeline이 공유하는
// Milestone standardName → 논리 컬럼 id 및 색상 매핑의 단일 진실 소스(single source of truth).
//
// 색상 체계는 칸반보드의 실제 색상 체계를 채택한다:
//   waiting = 회색, flow_* = 보라, sb_* = 주황, figma = 초록

/** Milestone standardName → 논리 컬럼 id */
export const MILESTONE_TO_COLUMN: Record<string, string> = {
  'Flow 초안': 'flow_draft',
  'Flow 상세': 'flow_detail',
  'Flow 상세보완': 'flow_supplement',
  'SB v0.2': 'sb_v02',
  'SB v0.8': 'sb_v08',
  'SB v1.0': 'sb_v10',
  Figma: 'figma',
};

/** Revise 계열 milestone → 논리 컬럼 id */
export const REVISE_MAPPING: Record<string, string> = {
  'Flow Revise': 'flow_supplement',
  'SB Revise': 'sb_v10',
  'Figma Revise': 'figma',
};

export interface ColumnResolution {
  columnId: string;
  isRevise: boolean;
}

/**
 * Milestone standardName + fallback 상태 → 논리 컬럼 id + Revise 여부.
 * 기존 DomainKanbanView의 getColumnForTicket 로직을 이동한 것.
 *
 * 매칭 우선순위:
 *   1. REVISE_MAPPING 매칭 (isRevise=true)
 *   2. MILESTONE_TO_COLUMN 매칭 (isRevise=false)
 *   3. fallbackStatus가 '대기'/'향후계획'/'일정미지정'이면 waiting
 *   4. 기본 waiting
 */
export function resolveColumn(standardName: string, fallbackStatus: string): ColumnResolution {
  const reviseMapped = REVISE_MAPPING[standardName];
  if (reviseMapped) return { columnId: reviseMapped, isRevise: true };

  const columnId = MILESTONE_TO_COLUMN[standardName];
  if (columnId) return { columnId, isRevise: false };

  if (['대기', '향후계획', '일정미지정'].includes(fallbackStatus)) {
    return { columnId: 'waiting', isRevise: false };
  }

  return { columnId: 'waiting', isRevise: false };
}

/**
 * 컬럼 id → 간트 막대 배경/테두리 Tailwind 클래스.
 * 칸반의 getCardActiveBorderColor 색상 체계(waiting=회색, flow_*=보라,
 * sb_*=주황, figma=초록)를 기반으로 막대용 채도(bg-X-400 border-X-600)를 사용한다.
 */
export function getBarColorClass(columnId: string): string {
  switch (columnId) {
    case 'waiting':
      return 'bg-gray-400 border-gray-600';
    case 'flow_draft':
    case 'flow_detail':
    case 'flow_supplement':
      return 'bg-purple-400 border-purple-600';
    case 'sb_v02':
    case 'sb_v08':
    case 'sb_v10':
      return 'bg-orange-400 border-orange-600';
    case 'figma':
      return 'bg-green-400 border-green-600';
    default:
      return 'bg-gray-400 border-gray-600';
  }
}

/**
 * 컬럼 id → 헤더 배경 Tailwind 클래스.
 * 기존 DomainKanbanView의 getColumnHeaderBg 로직을 이동한 것.
 */
export function getColumnHeaderBg(columnId: string): string {
  switch (columnId) {
    case 'waiting':
      return 'bg-gray-100 border-b-gray-400';
    case 'flow_draft':
    case 'flow_detail':
    case 'flow_supplement':
      return 'bg-purple-50 border-b-purple-400';
    case 'sb_v02':
    case 'sb_v08':
    case 'sb_v10':
      return 'bg-orange-50 border-b-orange-400';
    case 'figma':
      return 'bg-green-50 border-b-green-400';
    default:
      return 'bg-gray-100 border-b-gray-400';
  }
}


// ===== 분석상태 뱃지 스타일 (칸반보드와 공유) =====

/**
 * sbfAnalysisStatus → 뱃지 배경/텍스트 Tailwind 클래스.
 * 도메인 칸반보드의 getStatusBadgeStyle과 동일 색상 체계를 단일 소스로 공유한다.
 */
export function getStatusBadgeStyle(status: string): string {
  switch (status) {
    case '최종완료': return 'bg-blue-100 text-blue-600';
    case '진행중': return 'bg-green-100 text-green-700';
    case '대기': return 'bg-gray-200 text-gray-600';
    case '향후계획': return 'bg-yellow-100 text-yellow-700';
    case '제외': return 'bg-red-100 text-red-600';
    case '날짜검증필요': return 'bg-pink-100 text-pink-600';
    case '일정미지정': return 'bg-slate-200 text-slate-600';
    // ===== 엑셀 원본 상태 표시용 색상 (타임라인 배지 원본값 표시) =====
    case '검수완료': return 'bg-indigo-100 text-indigo-600';
    case '작업완료': return 'bg-teal-100 text-teal-700';
    case '현장대리인검토완료': return 'bg-sky-100 text-sky-700';
    case '제외검토중': return 'bg-orange-100 text-orange-700';
    case '일정변경중': return 'bg-amber-100 text-amber-700';
    case '취소': return 'bg-gray-300 text-gray-700';
    default: return 'bg-gray-100 text-gray-500';
  }
}
