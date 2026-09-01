import {
  dateToX,
  durationToWidth,
  parseLocalDate,
} from '../../../core/sbf/timelineLayout';
import type {
  PlacedBar,
  TimeScale,
  TooltipModel,
} from '../../../core/sbf/timelineLayout';
import { buildTooltipModel } from '../../../core/sbf/timelineLayout';
import { getBarColorClass, getStatusBadgeStyle } from '../../../core/sbf/milestoneColors';
import type { SbfTicket } from '../../../core/sbf/types';

/**
 * 간트 막대 한 개의 높이(px). TaskIdRow에서 행 높이 계산에 재사용한다.
 */
export const BAR_HEIGHT = 24;

/**
 * 레인(가로 줄) 사이 세로 간격(px). TaskIdRow에서 재사용한다.
 */
export const LANE_GAP = 6;

interface GanttBarProps {
  placed: PlacedBar;
  scale: TimeScale;
  onHover: (model: TooltipModel, e: React.MouseEvent) => void;
  onLeave: () => void;
  onSelect: (ticket: SbfTicket) => void;
}

/**
 * 간트 막대 컴포넌트 (R6.1/R6.2/R6.3/R8.2).
 *
 * - 위치/폭은 순수 레이아웃 유틸(dateToX/durationToWidth)로 계산한다.
 * - 색상은 getBarColorClass(bar.columnId).
 * - Revise 막대는 점선 테두리로 구분한다.
 * - 분석상태(대기/진행중/최종완료/제외 등)를 칸반보드와 동일한 뱃지로 표시한다.
 * - hover 시 툴팁 모델을 상위로 전달한다.
 */
export function GanttBar({ placed, scale, onHover, onLeave, onSelect }: GanttBarProps) {
  const { bar } = placed;
  const { ticket } = bar;
  const left = dateToX(parseLocalDate(bar.start), scale);
  const width = durationToWidth(
    parseLocalDate(bar.start),
    parseLocalDate(bar.end),
    scale
  );
  const top = placed.laneIndex * (BAR_HEIGHT + LANE_GAP);
  const colorClass = getBarColorClass(bar.columnId);
  // 배지는 엑셀 원본 상태(originalStatus)를 그대로 표시한다. 빈값이면 계산된 분석상태로 폴백.
  const status = ticket.originalStatus?.trim() || ticket.sbfAnalysisStatus;

  return (
    <div
      className={`absolute flex cursor-pointer items-center gap-1.5 overflow-hidden rounded px-1.5 text-base text-white ${colorClass} ${
        bar.isRevise ? 'border-dashed border-2' : ''
      }`}
      style={{ left, width, top, height: BAR_HEIGHT }}
      onMouseEnter={(e) => onHover(buildTooltipModel(ticket), e)}
      onMouseLeave={onLeave}
      onClick={(e) => { e.stopPropagation(); onSelect(ticket); }}
    >
      {/* 분석상태 뱃지 (칸반보드와 동일 색상 체계) */}
      <span
        className={`shrink-0 rounded px-1.5 py-0.5 text-sm font-semibold leading-tight ${getStatusBadgeStyle(status)}`}
      >
        {status}
      </span>
      <span className="truncate">{bar.ticket.milestone.standardName}</span>
    </div>
  );
}

export default GanttBar;




