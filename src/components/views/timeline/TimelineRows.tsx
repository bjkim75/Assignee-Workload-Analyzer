import { useMemo } from 'react';
import type {
  TaskIdRow,
  DomainGroup,
  TrackGroup,
  TimeScale,
  TooltipModel,
} from '../../../core/sbf/timelineLayout';
import { packLanes, buildTooltipModel } from '../../../core/sbf/timelineLayout';
import { getStatusBadgeStyle, REVISE_MAPPING } from '../../../core/sbf/milestoneColors';
import { GanttBar, BAR_HEIGHT, LANE_GAP } from './GanttBar';
import type { SbfTicket } from '../../../core/sbf/types';

// ============================================================
// Milestone Timeline - 행/그룹 컴포넌트 (Task 8.4)
//
// 이름 충돌 주의: timelineLayout.ts에 동명의 "타입"(TaskIdRow/DomainGroup/
// TrackGroup)이 있으므로, 여기서 정의하는 "React 컴포넌트"는
// TaskIdRowView / DomainGroupView / TrackGroupView 로 명명한다.
// (타입은 그대로 import 하여 props 타입으로 사용)
//
// 날짜→픽셀 변환은 GanttBar/packLanes가 담당하며, 여기서는 조립만 한다.
// 접힌 그룹은 하위 컴포넌트를 렌더링하지 않는다(lazy, R13.3).
// ============================================================

/** GanttBar와 동일한 hover 시그니처 */
type OnHover = (model: TooltipModel, e: React.MouseEvent) => void;
type OnLeave = () => void;
type OnSelect = (ticket: SbfTicket) => void;

// ============================================================
// TaskIdRowView: 좌측 고정 셀 + 우측 lane 영역 (R4.1/R4.2/R4.3/R7.1)
// ============================================================

interface TaskIdRowViewProps {
  row: TaskIdRow;
  scale: TimeScale;
  /** 왼쪽 고정 컬럼 폭(px). 예: 240 */
  leftColWidth: number;
  onHover: OnHover;
  onLeave: OnLeave;
  onSelect: OnSelect;
}

/**
 * 업무 ID 행.
 *
 * 레이아웃:
 *   - 루트는 flex 행. 좌측 LeftFixedCell(`sticky left-0`)은 가로 스크롤 시 고정되고,
 *     우측 LaneArea(`relative`, 폭 scale.totalWidth)에 GanttBar들을 absolute 배치한다.
 *   - packLanes(row.bars)로 레인 배치를 계산(useMemo, row.bars 의존)한다.
 *   - 행 높이 = laneCount * (BAR_HEIGHT + LANE_GAP), 최소 1레인 높이 보장.
 *     좌측 셀도 동일 높이로 맞춰 정렬을 유지한다.
 */
export function TaskIdRowView({ row, scale, leftColWidth, onHover, onLeave, onSelect }: TaskIdRowViewProps) {
  const { placed, laneCount } = useMemo(() => packLanes(row.bars), [row.bars]);

  // 행 높이 가변: 최소 2레인 보장(그룹 간 높이 통일), 겹침이 많으면 레인 수만큼 확장
  const laneCountClamped = Math.max(laneCount, 2);
  const rowHeight = laneCountClamped * (BAR_HEIGHT + LANE_GAP);
  const laneHeight = rowHeight;

  // 현재 Milestone이 Revise 계열인지
  const isReviseMs = !!row.currentMilestone && !!REVISE_MAPPING[row.currentMilestone];
  // Revise가 이동한 Track 중 자기 Track 제외 = 다른 곳으로 이동 대상
  const movedTracks = isReviseMs ? row.reviseTracks.filter((t) => t !== row.track) : [];
  const isMovedRow = movedTracks.length > 0;

  return (
    <div
      className="flex border-b border-gray-100"
      style={{ height: rowHeight, width: leftColWidth + scale.totalWidth }}
    >
      {/* 좌측 고정 셀 */}
      <div
        className={`sticky left-0 z-10 flex flex-shrink-0 flex-col justify-center overflow-hidden border-r border-gray-200 px-2 py-1 ${isMovedRow ? 'bg-red-50' : 'bg-white'}`}
        style={{ width: leftColWidth }}
      >
        <div className="truncate text-base font-bold text-gray-800">
          {row.taskId}
          <span>
            {' ('}
            {row.currentMilestone ?? '-'}
            {isMovedRow ? (
              <>
                {': '}
                <span className="font-bold text-red-600">{movedTracks.join(', ')}</span>
              </>
            ) : isReviseMs ? null : (
              <>
                {': '}
                {row.track}
              </>
            )}
            {')'}
          </span>
        </div>
        <div className="truncate text-sm text-gray-600">{row.taskName}</div>
      </div>

      {/* 우측 lane 영역 (막대는 세로 중앙 정렬) */}
      <div className="relative flex-shrink-0" style={{ width: scale.totalWidth, height: rowHeight }}>
        <div className="absolute inset-x-0" style={{ top: Math.max(0, (rowHeight - laneHeight) / 2), height: laneHeight }}>
          {placed.map((p, i) => (
            <GanttBar
              key={`${p.bar.ticket.id}|${p.bar.start}|${p.bar.ticket.milestone.standardName}|${i}`}
              placed={p}
              scale={scale}
              onHover={onHover}
              onLeave={onLeave}
              onSelect={onSelect}
            />
          ))}
        </div>
        {row.unscheduled.length > 0 && (
          <div className="sticky right-0 z-[8] flex h-full items-center gap-1 bg-white/90 px-1 shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.15)]">
            <span className="shrink-0 text-[10px] font-medium text-gray-400">일정미정</span>
            {row.unscheduled.map((b, ui) => (
              <button
                type="button"
                key={`${b.ticket.id}|${b.ticket.milestone.standardName}|${ui}`}
                onMouseEnter={(e) => onHover(buildTooltipModel(b.ticket), e)}
                onMouseLeave={onLeave}
                className={`shrink-0 rounded px-1.5 py-0.5 text-xs font-semibold ${getStatusBadgeStyle(b.ticket.originalStatus?.trim() || b.ticket.sbfAnalysisStatus)}`}
                title={b.ticket.milestone.standardName}
              >
                {(b.ticket.originalStatus?.trim() || b.ticket.sbfAnalysisStatus)} · {b.ticket.milestone.standardName}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// DomainGroupView: 도메인 헤더 + 하위 행 (R3.4)
// ============================================================

interface DomainGroupViewProps {
  group: DomainGroup;
  scale: TimeScale;
  leftColWidth: number;
  /** true면 하위 행을 렌더하지 않는다(lazy, R13.3) */
  collapsed: boolean;
  onToggle: () => void;
  onHover: OnHover;
  onLeave: OnLeave;
  onSelect: OnSelect;
}

/**
 * 도메인 그룹.
 *   - 헤더 행: 도메인명 + 업무 ID 건수, 접기/펼치기 토글(▶/▼). 좌측 sticky.
 *   - collapsed=false면 group.rows를 TaskIdRowView로 렌더, collapsed=true면 미렌더.
 */
export function DomainGroupView({
  group,
  scale,
  leftColWidth,
  collapsed,
  onToggle,
  onHover,
  onLeave,
  onSelect,
}: DomainGroupViewProps) {
  return (
    <div>
      <div className="flex border-b border-gray-200 bg-gray-50" style={{ width: leftColWidth + scale.totalWidth }}>
        <button
          type="button"
          onClick={onToggle}
          className="sticky left-0 z-10 flex flex-shrink-0 items-center gap-1 border-r border-gray-200 bg-gray-50 px-2 py-1.5 text-left text-base font-medium text-gray-700 hover:bg-gray-100"
          style={{ width: leftColWidth }}
          aria-expanded={!collapsed}
        >
          <span className="w-3 shrink-0 text-gray-400">{collapsed ? '▶' : '▼'}</span>
          <span className="truncate">{group.domain}</span>
          <span className="shrink-0 text-gray-400">({group.taskCount})</span>
        </button>
        <div className="flex-shrink-0" style={{ width: scale.totalWidth }} />
      </div>

      {!collapsed &&
        group.rows.map((row) => (
          <TaskIdRowView
            key={`${row.track}/${row.domain}/${row.taskId}`}
            row={row}
            scale={scale}
            leftColWidth={leftColWidth}
            onHover={onHover}
            onLeave={onLeave}
              onSelect={onSelect}
          />
        ))}
    </div>
  );
}

// ============================================================
// TrackGroupView: Track 헤더 + (도메인 그룹 | 평면 행) (R3.2/R3.3/R3.4/R3.5)
// ============================================================

interface TrackGroupViewProps {
  track: TrackGroup;
  scale: TimeScale;
  leftColWidth: number;
  /** true면 도메인 그룹으로, false면 도메인 헤더 없이 평면 행으로 렌더 */
  groupByDomain: boolean;
  /** 접힘 상태 키 집합. Track 키 `track:${track}`, 도메인 키 `domain:${track}/${domain}` */
  collapsedKeys: Set<string>;
  onToggle: (key: string) => void;
  onHover: OnHover;
  onLeave: OnLeave;
  onSelect: OnSelect;
}

/** Track 접힘 키 */
function trackKey(track: string): string {
  return `track:${track}`;
}

/** 도메인 접힘 키 */
function domainKey(track: string, domain: string): string {
  return `domain:${track}/${domain}`;
}

/**
 * Track(분과) 그룹.
 *   - 헤더 행: Track명 + 기간(`start ~ end`, period 없으면 '-'), 접기/펼치기 토글. 좌측 sticky.
 *   - Track이 접혀 있으면 하위 미렌더(lazy, R13.3).
 *   - 펼쳐진 경우:
 *       groupByDomain=true  → track.domains를 DomainGroupView로 렌더(각 도메인 collapse는 collapsedKeys로 관리)
 *       groupByDomain=false → track.rows를 TaskIdRowView로 직접 나열(도메인 헤더 없음)
 */
export function TrackGroupView({
  track,
  scale,
  leftColWidth,
  groupByDomain,
  collapsedKeys,
  onToggle,
  onHover,
  onLeave,
  onSelect,
}: TrackGroupViewProps) {
  const tKey = trackKey(track.track);
  const trackCollapsed = collapsedKeys.has(tKey);
  const periodLabel = track.period ? `${track.period.start} ~ ${track.period.end}` : '-';

  return (
    <div>
      <div className="flex border-b border-gray-300 bg-gray-100" style={{ width: leftColWidth + scale.totalWidth }}>
        <button
          type="button"
          onClick={() => onToggle(tKey)}
          className="sticky left-0 z-10 flex flex-shrink-0 items-center gap-2 border-r border-gray-300 bg-gray-100 px-2 py-1.5 text-left text-base font-semibold text-gray-800 hover:bg-gray-200"
          style={{ width: leftColWidth }}
          aria-expanded={!trackCollapsed}
        >
          <span className="w-3 shrink-0 text-gray-500">{trackCollapsed ? '▶' : '▼'}</span>
          <span className="shrink-0">{track.track}</span>
          <span className="truncate text-sm font-normal text-gray-500">({periodLabel})</span>
        </button>
        <div className="flex-shrink-0" style={{ width: scale.totalWidth }} />
      </div>

      {!trackCollapsed &&
        (groupByDomain
          ? track.domains.map((domain) => {
              const dKey = domainKey(track.track, domain.domain);
              return (
                <DomainGroupView
                  key={dKey}
                  group={domain}
                  scale={scale}
                  leftColWidth={leftColWidth}
                  collapsed={collapsedKeys.has(dKey)}
                  onToggle={() => onToggle(dKey)}
                  onHover={onHover}
                  onLeave={onLeave}
              onSelect={onSelect}
                />
              );
            })
          : track.rows.map((row) => (
              <TaskIdRowView
                key={`${row.track}/${row.domain}/${row.taskId}`}
                row={row}
                scale={scale}
                leftColWidth={leftColWidth}
                onHover={onHover}
                onLeave={onLeave}
              onSelect={onSelect}
              />
            )))}
    </div>
  );
}



























