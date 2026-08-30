import { useMemo, useState, useRef, useCallback, useEffect } from 'react';
import { useSbfAnalysis } from '../../context/SbfAnalysisContext';
import type { SbfTicket } from '../../core/sbf/types';
import {
  applyTimelineFilter,
  buildTimelineHierarchy,
  computeTimeScale,
  computeTodayMarker,
  type TimelineFilter,
  type TimeUnit,
} from '../../core/sbf/timelineLayout';
import { TimelineToolbar } from './timeline/TimelineToolbar';
import { TimelineFilterPanel } from './timeline/TimelineFilterPanel';
import { TimelineHeader } from './timeline/TimelineHeader';
import { TrackGroupView } from './timeline/TimelineRows';

// ============================================================
// Milestone Timeline - 메인 뷰 (Task 9.1)
//
// WBS 분석 결과(taskIdGroups)를 간트차트 타임라인으로 시각화한다.
// 순수 로직(timelineLayout)과 하위 UI 컴포넌트를 조립/오케스트레이션한다.
//   filter → applyTimelineFilter → buildTimelineHierarchy → computeTimeScale
//   레인 배치(packLanes)/날짜→픽셀 변환은 하위 컴포넌트(TrackGroupView/GanttBar)가 담당.
//
// 상태는 탭 로컬(전역 미공유, Q11)로만 관리한다.
// ============================================================

/** 왼쪽 고정 컬럼 폭(px) */
const LEFT_COL_WIDTH = 340;

/** 빈 필터 (모든 필드 비어 있음 → applyTimelineFilter 항등) */
const EMPTY_FILTER: TimelineFilter = {
  wbsAssignee: '',
  sktbAssignee: '',
  sbfTaskId: '',
};

/** 필터가 하나라도 활성인지 여부 */
function isFilterActive(f: TimelineFilter): boolean {
  return f.wbsAssignee !== '' || f.sktbAssignee !== '' || f.sbfTaskId !== '';
}

export default function MilestoneTimelineView() {
  const { taskIdGroups, isReady } = useSbfAnalysis();

  // 탭별 독립 상태 (전역 공유 안 함)
  const [filter, setFilter] = useState<TimelineFilter>(EMPTY_FILTER);
  const [unit, setUnit] = useState<TimeUnit>('week'); // 기본 주 단위 (R5.2)
  const [groupByDomain, setGroupByDomain] = useState(false); // 기본: 분과 그룹 해제 (R3.4)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [selectedTicket, setSelectedTicket] = useState<SbfTicket | null>(null);

  // useMemo 파이프라인 (R13.3)
  const filtered = useMemo(
    () => applyTimelineFilter(taskIdGroups, filter),
    [taskIdGroups, filter],
  );
  const tree = useMemo(
    () => buildTimelineHierarchy(filtered, { groupByDomain }),
    [filtered, groupByDomain],
  );
  const scale = useMemo(() => computeTimeScale(tree, unit), [tree, unit]);

  // body 관통 오늘 세로선 x (헤더는 TimelineHeader가 자체 표시)
  const todayX = useMemo(() => computeTodayMarker(new Date(), scale), [scale]);

  // ===== 접기/펼치기 =====

  // 전체 펼치기: collapsed 비우기 (R3.5)
  const handleExpandAll = () => setCollapsed(new Set());

  // 전체 닫기: 모든 그룹 키 수집 후 collapsed에 채우기 (R3.5)
  // 키 형식은 TimelineRows.tsx와 일치해야 함:
  //   Track 키   `track:${track.track}`
  //   도메인 키   `domain:${track.track}/${domain.domain}`
  const handleCollapseAll = () => {
    const keys = new Set<string>();
    for (const track of tree.tracks) {
      keys.add(`track:${track.track}`);
      for (const domain of track.domains) {
        keys.add(`domain:${track.track}/${domain.domain}`);
      }
    }
    setCollapsed(keys);
  };

  // 개별 토글
  const handleToggle = (key: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // ===== hover 툴팁 비활성화 (no-op) — 세부 정보는 클릭 시 상단 패널로 표시 =====
  const handleHover = () => {};
  const handleLeave = () => {};

  // ===== 가로 스크롤 동기화 (상단 스크롤바 <-> 본문) =====
  const topScrollRef = useRef<HTMLDivElement>(null);
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const syncingRef = useRef(false);

  const handleTopScroll = useCallback(() => {
    if (syncingRef.current) { syncingRef.current = false; return; }
    if (topScrollRef.current && bodyScrollRef.current) {
      syncingRef.current = true;
      bodyScrollRef.current.scrollLeft = topScrollRef.current.scrollLeft;
    }
  }, []);

  const handleBodyScroll = useCallback(() => {
    if (syncingRef.current) { syncingRef.current = false; return; }
    if (topScrollRef.current && bodyScrollRef.current) {
      syncingRef.current = true;
      topScrollRef.current.scrollLeft = bodyScrollRef.current.scrollLeft;
    }
  }, []);

  // Shift + 마우스 휠 → 가로 스크롤. 본문은 overflow-x-hidden이므로 상단 스크롤바(topScrollRef)를
  // 이동시키고 동기화 로직으로 본문도 함께 이동시킨다.
  const handleWheel = useCallback((e: React.WheelEvent) => {
    if (!e.shiftKey) return;
    const top = topScrollRef.current;
    const body = bodyScrollRef.current;
    if (!top || !body) return;
    // shift+휠은 브라우저/OS에 따라 deltaX 또는 deltaY로 들어옴 → 둘 중 큰 값 사용
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (delta === 0) return;
    e.preventDefault();
    const next = top.scrollLeft + delta;
    top.scrollLeft = next;
    body.scrollLeft = next;
  }, []);

  // 진입 시 오늘 날짜가 타임라인 뷰포트 중앙에 오도록 초기 가로 스크롤 위치 설정.
  // todayX(오늘 x, 좌측 고정 컬럼 제외한 타임라인 내부 좌표)가 null이 아닐 때 1회 적용.
  const didInitScrollRef = useRef(false);
  useEffect(() => {
    if (didInitScrollRef.current) return;
    if (todayX === null) return;
    const body = bodyScrollRef.current;
    if (!body) return;
    // 타임라인 가시 폭(좌측 고정 컬럼 제외)의 절반만큼 왼쪽으로 당겨 오늘을 중앙에 배치
    const timelineViewport = body.clientWidth - LEFT_COL_WIDTH;
    const target = Math.max(0, todayX - timelineViewport / 2);
    body.scrollLeft = target;
    if (topScrollRef.current) topScrollRef.current.scrollLeft = target;
    didInitScrollRef.current = true;
  }, [todayX]);

  // ===== 데이터 요약 =====
  const trackCount = tree.tracks.length;
  const rowCount = tree.tracks.reduce((sum, t) => sum + t.rows.length, 0);
  const barCount = tree.tracks.reduce(
    (sum, t) => sum + t.rows.reduce((s, r) => s + r.bars.length, 0),
    0,
  );

  // ===== Empty / Loading (Error Handling 섹션) =====

  if (!isReady) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-gray-500">
        파일을 업로드하면 타임라인이 표시됩니다.
      </div>
    );
  }

  const isEmpty = tree.tracks.length === 0;

  return (
    <div className="flex flex-col gap-3">
      {/* 상단 고정 영역: 제목 / 요약 / 툴바 / 필터 */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-gray-900">Milestone Timeline</h2>
          {!isEmpty && (
            <div className="text-xs text-gray-500">
              트랙 {trackCount} · 업무 ID {rowCount} · 막대 {barCount}
            </div>
          )}
        </div>

        <TimelineToolbar
          onExpandAll={handleExpandAll}
          onCollapseAll={handleCollapseAll}
          groupByDomain={groupByDomain}
          onToggleGroupByDomain={() => setGroupByDomain((v) => !v)}
          unit={unit}
          onUnitChange={setUnit}
        />

        <TimelineFilterPanel
          filter={filter}
          onChange={setFilter}
          onReset={() => setFilter(EMPTY_FILTER)}
        />

        {/* 선택된 바차트 세부 정보 패널 (도메인 칸반보드와 동일 형식) */}
        {selectedTicket && (
          <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3">
            <div className="flex items-start justify-between">
              <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-3 lg:grid-cols-4">
                <DetailItem label="Jira Key" value={selectedTicket.jiraKey || selectedTicket.id} />
                <DetailItem label="업무 ID" value={selectedTicket.sbfTaskId} />
                <DetailItem label="Milestone" value={selectedTicket.milestone.standardName} />
                <DetailItem label="원본상태" value={selectedTicket.originalStatus} />
                <DetailItem label="분석상태" value={selectedTicket.sbfAnalysisStatus} />
                <DetailItem label="WBS 담당자" value={selectedTicket.wbsAssignee} />
                <DetailItem label="SKT/B 담당자" value={selectedTicket.sktbAssignee} />
                <DetailItem label="계획시작일" value={selectedTicket.planStartDate ?? '-'} />
                <DetailItem label="계획종료일" value={selectedTicket.planEndDate ?? '-'} />
                <DetailItem label="SKT/B점검일" value={selectedTicket.inspectionDate ?? '-'} />
                <DetailItem label="Track" value={selectedTicket.track} />
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="ml-2 shrink-0 rounded px-2 py-1 text-xs text-blue-600 hover:bg-blue-100"
              >
                닫기
              </button>
            </div>
            <div className="mt-2 text-xs text-gray-700">
              <span className="font-medium">요약:</span> {selectedTicket.summary}
            </div>
          </div>
        )}
      </div>

      {/* 본문 */}
      {isEmpty ? (
        <div className="flex h-64 items-center justify-center text-sm text-gray-500">
          {isFilterActive(filter)
            ? '필터 조건에 맞는 데이터가 없습니다.'
            : '표시할 데이터가 없습니다.'}
        </div>
      ) : (
        <div className="rounded border border-gray-200">
          {/* 상단 가로 스크롤바 (항상 노출, 기간 행 위쪽). 좌측 고정 컬럼 폭만큼 여백 */}
          <div className="flex border-b border-gray-200 bg-gray-50">
            <div className="flex-shrink-0" style={{ width: LEFT_COL_WIDTH }} />
            <div
              ref={topScrollRef}
              onScroll={handleTopScroll}
              className="flex-1 overflow-x-auto overflow-y-hidden"
            >
              {/* 스크롤 폭을 본문과 동일하게 맞추기 위한 더미 트랙 */}
              <div style={{ width: scale.totalWidth, height: 1 }} />
            </div>
          </div>

          {/* 본문 스크롤 영역 (세로만, 가로는 상단 스크롤바로 제어) */}
          <div
            ref={bodyScrollRef}
            onScroll={handleBodyScroll}
            onWheel={handleWheel}
            className="overflow-y-auto overflow-x-hidden"
            style={{ maxHeight: 'calc(100vh - 260px)' }}
            onMouseLeave={handleLeave}
          >
            {/* 콘텐츠 wrapper: relative 기준. 폭=좌측컬럼+타임라인, 높이=콘텐츠 전체.
                today marker가 이 wrapper 전체(모든 행)를 세로로 관통한다. */}
            <div
              className="relative"
              style={{ width: LEFT_COL_WIDTH + scale.totalWidth }}
            >
              {/* 날짜 눈금 헤더 (sticky top-0) */}
              <TimelineHeader scale={scale} leftColWidth={LEFT_COL_WIDTH} />

              {/* Track 그룹들 */}
              {tree.tracks.map((track) => (
                <TrackGroupView
                  key={track.track}
                  track={track}
                  scale={scale}
                  leftColWidth={LEFT_COL_WIDTH}
                  groupByDomain={groupByDomain}
                  collapsedKeys={collapsed}
                  onToggle={handleToggle}
                  onHover={handleHover}
                  onLeave={handleLeave}
                  onSelect={setSelectedTicket}
                />
              ))}

              {/* today marker: wrapper 전체를 관통하는 세로선 (좌측 고정 컬럼 이후 위치).
                  단, 좌측 고정 컬럼 영역과 sticky 헤더 위에서는 가려지도록 z-index 조정. */}
              {todayX !== null && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-[5] w-px bg-red-400"
                  style={{ left: LEFT_COL_WIDTH + todayX }}
                />
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}


// 상세 패널 항목 (도메인 칸반보드 DetailItem과 동일)
function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-gray-500">{label}: </span>
      <span className="font-medium text-gray-800">{value}</span>
    </div>
  );
}





