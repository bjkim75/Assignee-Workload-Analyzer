# Design Document

## Overview

"Milestone Timeline"은 WBS Excel 분석 결과(SBF 업무 ID 데이터)를 간트차트 형태로 시각화하는 읽기 전용 신규 탭이다. 기존 `SbfAnalysisContext.taskIdGroups` 데이터를 그대로 재사용하고, 각 Milestone 티켓을 계획시작일~계획종료일 기준으로 막대(bar)로 그린다. 세로축은 Track(분과) → 도메인 → 업무 ID 3단 계층, 가로축은 날짜 축이다. 외부 간트/차트 라이브러리를 사용하지 않고 CSS + Tailwind + absolute positioning으로 직접 구현한다.

설계의 핵심 원칙은 다음 네 가지다.

1. **데이터 재사용**: 파싱/집계/현재 Milestone 판정은 기존 `taskIdAggregator`가 이미 수행했다. 타임라인은 이 결과를 계층 변환·레이아웃 계산만 수행하고 재구현하지 않는다.
2. **순수 로직 분리**: 날짜→픽셀 매핑, 레인 배치, Track 기간 계산, 계층 변환 등 계산 로직은 React 컴포넌트와 분리된 순수 모듈(`src/core/sbf/timelineLayout.ts`)로 두어 단위 테스트가 가능하게 한다.
3. **색상 체계 공유**: 도메인 칸반보드에 하드코딩된 Milestone→색상 매핑을 공용 모듈(`src/core/sbf/milestoneColors.ts`)로 추출하여 칸반보드와 타임라인이 공유한다. 색상 하드코딩 중복을 제거한다.
4. **날짜 원본 보존**: `planStartDate`/`planEndDate`는 Excel에서 읽어 정규화된 문자열('YYYY-MM-DD')을 **그대로** 사용한다. 표시(툴팁, Track 기간 등)에 나타나는 날짜 값은 어떠한 재계산·오프셋·타임존 변환도 가하지 않는다. Date 객체로의 파싱은 **오직 막대의 화면상 픽셀 위치(일수 차이)를 구하기 위한 내부 계산에만** 사용하며, 이 계산 결과가 표시 문자열을 바꾸지 않는다.

> **날짜 처리 주의(회귀 방지)**: 과거 Excel 날짜가 1일씩 어긋나는 이슈가 있었다(SheetJS `cellDates:true` + serial 오프셋 보정으로 해결됨). 타임라인은 이미 정규화된 `planStartDate`/`planEndDate` 문자열을 신뢰하고 그대로 표시한다. 픽셀 계산 시 로컬 타임존에 의한 하루 밀림을 방지하기 위해, 문자열을 파싱할 때 반드시 **로컬 자정 고정 파싱**(예: `new Date(y, m-1, d)` 형태로 연/월/일을 직접 분해)하고, `Date.parse('YYYY-MM-DD')`처럼 UTC로 해석될 수 있는 방식은 사용하지 않는다.

이 문서는 요구사항(`requirements.md`) Requirement 1~14 전체를 대상으로 하며, Requirement 14의 미결정 항목(Q2/Q3/Q4/Q7/Q8/Q9/Q11)은 제안된 기본값을 채택하여 설계에 반영한다.

## Architecture

### 데이터 흐름

```
AnalysisContext.analysisResult
        │  (WBS Excel 파싱 결과)
        ▼
SbfAnalysisContext.taskIdGroups   ← 기존 소스, 재사용 (aggregateByTaskId)
        │  TaskIdGroup[] (currentMilestone, domain, tracks, tickets[])
        ▼
[MilestoneTimelineView]
        │
        ├─ 1. 필터 적용        applyTimelineFilter(taskIdGroups, filter)  (useMemo)
        │
        ├─ 2. 계층 변환        buildTimelineHierarchy(groups, { groupByDomain })  (useMemo)
        │        → TimelineTree: Track[] → Domain[] → TaskIdRow[]
        │
        ├─ 3. 날짜 범위/스케일  computeTimeScale(tree, unit)  (useMemo)
        │        → TimeScale: rangeStart, rangeEnd, pxPerDay, ticks[]
        │
        ├─ 4. 레인 배치        각 TaskIdRow마다 packLanes(bars)  (useMemo, tree+scale 의존)
        │        → LaidOutRow: lanes 수, 각 bar의 {x, width, laneIndex}
        │
        └─ 5. 렌더            접힘 상태 반영, absolute positioning
```

### 컴포넌트 트리

```
MilestoneTimelineView                     (상태: filter, unit, groupByDomain, collapsed set)
├─ TimelineToolbar                        (전체 펼치기/닫기, 분과 그룹 해제, 월/주 전환)
├─ TimelineFilterPanel                    (WBS/SKT·B 담당자, 업무 ID, 초기화)  ← 칸반 FilterPanel 패턴 재사용
└─ TimelineCanvas                          (가로 스크롤 컨테이너)
   ├─ TimelineHeader                       (sticky top-0, 날짜 눈금 헤더 + today marker 상단)
   └─ TimelineBody
      └─ TrackGroup*                       (Track 헤더: Track명 + 기간, collapse)
         ├─ DomainGroup*                   (groupByDomain=true일 때만: 도메인명 + 건수, collapse)
         │  └─ TaskIdRow*                  (좌측 sticky 고정 컬럼 + 우측 lane 영역)
         │     ├─ LeftFixedCell            (sticky left-0: 업무ID/업무명/현재 Milestone)
         │     └─ LaneArea
         │        ├─ GanttBar*             (absolute, milestone 색상, 다중Track 뱃지)
         │        └─ TodayMarker           (세로선, 범위 밖이면 null)
         └─ (groupByDomain=false: TaskIdRow* 를 도메인 헤더 없이 직접 나열)
      └─ TimelineTooltip                   (hover 시 절대 위치 팝오버, 단일 인스턴스)
```

`*` = 배열 반복 렌더. 접힌 그룹은 하위 컴포넌트를 렌더링하지 않는다(lazy, Requirement 13.3).

### 모듈 배치

| 파일 | 종류 | 역할 |
|------|------|------|
| `src/core/sbf/milestoneColors.ts` | 순수 | Milestone standardName → 컬럼/색상 매핑 공용화 (칸반과 공유) |
| `src/core/sbf/timelineLayout.ts` | 순수 | 계층 변환, 날짜→픽셀, 눈금 생성, 레인 배치, Track 기간, 필터, 뱃지 분류, 툴팁 모델 |
| `src/components/views/MilestoneTimelineView.tsx` | 컴포넌트 | 메인 뷰, 상태 관리, useMemo 오케스트레이션 |
| `src/components/views/timeline/*.tsx` | 컴포넌트 | 하위 UI 컴포넌트(Header, TrackGroup, DomainGroup, TaskIdRow, GanttBar, Tooltip 등) |
| `src/core/sbf/__tests__/timelineLayout.test.ts` | 테스트 | 순수 로직 단위/속성 테스트 |

기존 `DomainKanbanView.tsx`의 `MILESTONE_TO_COLUMN`, `REVISE_MAPPING`, `getColumnHeaderBg`, `getCardActiveBorderColor`는 `milestoneColors.ts`로 이동하고 칸반뷰는 이를 import 하도록 리팩터링한다(Requirement 6.2).

## Components and Interfaces

### milestoneColors.ts (공용 색상 모듈)

칸반과 타임라인이 공유한다. 색상은 Tailwind 클래스 문자열로 반환한다.

```typescript
// Milestone standardName → 논리 컬럼 id
export const MILESTONE_TO_COLUMN: Record<string, string> = {
  'Flow 초안': 'flow_draft',
  'Flow 상세': 'flow_detail',
  'Flow 상세보완': 'flow_supplement',
  'SB v0.2': 'sb_v02',
  'SB v0.8': 'sb_v08',
  'SB v1.0': 'sb_v10',
  'Figma': 'figma',
};

export const REVISE_MAPPING: Record<string, string> = {
  'Flow Revise': 'flow_supplement',
  'SB Revise': 'sb_v10',
  'Figma Revise': 'figma',
};

export interface ColumnResolution {
  columnId: string;
  isRevise: boolean;
}

/** 티켓의 milestone → 논리 컬럼 id + Revise 여부 (칸반 getColumnForTicket 이동) */
export function resolveColumn(standardName: string, fallbackStatus: string): ColumnResolution;

/** 컬럼 id → 막대 배경/테두리 Tailwind 클래스 (칸반 색상 체계 재사용) */
export function getBarColorClass(columnId: string): string;   // 예: 'bg-purple-400 border-purple-600'

/** 헤더 배경 (칸반 getColumnHeaderBg 이동) */
export function getColumnHeaderBg(columnId: string): string;
```

> 주: 칸반보드의 헤더 색상 체계(waiting=회색, flow_*=보라, sb_*=주황, figma=초록)를 그대로 사용한다. 요구사항 6.2의 괄호 설명과 칸반 코드가 상이한 부분(요구사항 텍스트의 "초안=파랑")이 있으나, R6.2 인수 조건이 "칸반보드 색상 체계와 일치"를 최우선으로 명시하므로 **칸반 코드의 실제 색상 체계를 단일 진실 소스(single source of truth)로 채택**한다.

### timelineLayout.ts (순수 로직)

핵심 타입:

```typescript
import type { SbfTicket, TaskIdGroup } from './types';

// ── 계층 모델 ──
export interface TimelineBar {
  ticket: SbfTicket;
  columnId: string;          // 색상 결정용
  isRevise: boolean;
  start: string;             // 'YYYY-MM-DD' (유효 검증 통과)
  end: string;               // 'YYYY-MM-DD'
  badge: BadgeKind | null;   // 다중 Track 케이스 뱃지
}

export type BadgeKind = 'review' | 'move';  // 'Review' | '이동'

export interface TaskIdRow {
  taskId: string;
  taskName: string;
  currentMilestone: string | null;
  domain: string;            // 그룹 해제 시 행 라벨 병기용(Q9)
  track: string;             // 이 행이 속한 Track
  bars: TimelineBar[];       // 이 Track에 속한 막대만 (R8.1)
}

export interface DomainGroup {
  domain: string;
  taskCount: number;
  rows: TaskIdRow[];
}

export interface TrackGroup {
  track: string;
  period: { start: string; end: string } | null;  // min~max, 없으면 null (R3.2)
  domains: DomainGroup[];    // groupByDomain=false면 단일 '__flat__' 그룹에 전체 행
  rows: TaskIdRow[];         // 그룹 해제 시 평면 행 목록
}

export interface TimelineTree {
  tracks: TrackGroup[];
}

// ── 스케일 모델 ──
export type TimeUnit = 'week' | 'month';

export interface TimeScale {
  rangeStart: Date;          // min 계획시작일 - 패딩
  rangeEnd: Date;            // max 계획종료일 + 패딩
  pxPerDay: number;
  ticks: TimelineTick[];     // 눈금
  totalWidth: number;        // 전체 타임라인 픽셀 폭
}

export interface TimelineTick {
  date: Date;
  x: number;
  label: string;             // 주: 'MM/DD', 월: 'YYYY-MM'
}

// ── 필터 ──
export interface TimelineFilter {
  wbsAssignee: string;
  sktbAssignee: string;
  sbfTaskId: string;
}
```

핵심 함수 시그니처:

```typescript
// 유효한 계획 날짜 쌍인지 (둘 다 존재 && start <= end) — Q1, Q2 반영
export function hasValidPlanDates(t: SbfTicket): boolean;

// 필터 술어 (칸반 matchesFilter 패턴, R10.1)
export function applyTimelineFilter(groups: TaskIdGroup[], f: TimelineFilter): TaskIdGroup[];

// 다중 Track 뱃지 분류 (R8.2)
export function classifyBadge(t: SbfTicket): BadgeKind | null;

// 계층 변환 (R3.1, R8.1, Q3/Q4 정렬)
export function buildTimelineHierarchy(
  groups: TaskIdGroup[],
  opts: { groupByDomain: boolean }
): TimelineTree;

// Track 기간 (R3.2)
export function computeTrackPeriod(rows: TaskIdRow[]): { start: string; end: string } | null;

// 스케일 계산 (R5.1, R5.2, Q7, Q8)
export function computeTimeScale(tree: TimelineTree, unit: TimeUnit): TimeScale;

// 날짜 → x좌표 (R6.1)
export function dateToX(date: Date, scale: TimeScale): number;

// 기간 → 폭 (R6.1)
export function durationToWidth(start: Date, end: Date, scale: TimeScale): number;

// 눈금 생성 (R5.1)
export function generateTicks(rangeStart: Date, rangeEnd: Date, unit: TimeUnit, pxPerDay: number): TimelineTick[];

// 오늘 날짜선 x (R5.4) — 범위 밖이면 null
export function computeTodayMarker(today: Date, scale: TimeScale): number | null;

// 레인 배치 (R7.1)
export interface PlacedBar { bar: TimelineBar; laneIndex: number; }
export function packLanes(bars: TimelineBar[]): { placed: PlacedBar[]; laneCount: number };

// 툴팁 모델 (R9.1)
export interface TooltipModel {
  milestoneName: string; jiraKey: string; originalStatus: string;
  analysisStatus: string; planStart: string; planEnd: string;
  wbsAssignee: string; sktbAssignee: string;
  // delayDays는 의도적으로 제외 (R9.1 인수 조건)
}
export function buildTooltipModel(t: SbfTicket): TooltipModel;
```

### MilestoneTimelineView (메인 컴포넌트)

```typescript
export default function MilestoneTimelineView() {
  const { taskIdGroups, isReady } = useSbfAnalysis();

  // 탭별 독립 상태 (Q11: 전역 공유 안 함)
  const [filter, setFilter] = useState<TimelineFilter>(EMPTY_FILTER);
  const [unit, setUnit] = useState<TimeUnit>('week');          // 기본 주 단위 (R5.2)
  const [groupByDomain, setGroupByDomain] = useState(true);    // 분과 그룹 (R3.4)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [hover, setHover] = useState<{ model: TooltipModel; x: number; y: number } | null>(null);

  const filtered = useMemo(() => applyTimelineFilter(taskIdGroups, filter), [taskIdGroups, filter]);
  const tree     = useMemo(() => buildTimelineHierarchy(filtered, { groupByDomain }), [filtered, groupByDomain]);
  const scale    = useMemo(() => computeTimeScale(tree, unit), [tree, unit]);
  // 레인 배치는 각 행 렌더 시 useMemo (또는 tree+scale 의존 사전계산 맵)
  ...
}
```

## Data Models

### 계층 변환 로직 (buildTimelineHierarchy)

taskIdGroups를 Track → 도메인 → 업무 ID 3단 트리로 변환한다. 다중 Track 처리가 핵심이다.

```typescript
export function buildTimelineHierarchy(
  groups: TaskIdGroup[],
  opts: { groupByDomain: boolean }
): TimelineTree {
  // 1. (track) → (domain) → TaskIdRow[] 중첩 맵 구성
  const trackMap = new Map<string, Map<string, TaskIdRow[]>>();

  for (const g of groups) {
    // 그룹의 티켓을 Track별로 분할 → 한 업무 ID가 여러 Track이면 Track마다 행 생성 (R8.1)
    const byTrack = new Map<string, SbfTicket[]>();
    for (const t of g.tickets) {
      const track = t.track || '미지정';
      if (!byTrack.has(track)) byTrack.set(track, []);
      byTrack.get(track)!.push(t);
    }

    for (const [track, tickets] of byTrack) {
      const bars: TimelineBar[] = tickets
        .filter(hasValidPlanDates)                       // 날짜 없음/이상 미표시 (R6.1, Q2)
        .map((t) => {
          const { columnId, isRevise } = resolveColumn(t.milestone.standardName, t.sbfAnalysisStatus);
          return {
            ticket: t, columnId, isRevise,
            start: t.planStartDate!, end: t.planEndDate!,
            badge: classifyBadge(t),
          };
        });

      const domain = g.domain || '미지정';
      const row: TaskIdRow = {
        taskId: g.taskId, taskName: g.taskName,
        currentMilestone: g.currentMilestone,             // 기존 판정 재사용 (R4.2)
        domain, track, bars,
      };

      if (!trackMap.has(track)) trackMap.set(track, new Map());
      const domMap = trackMap.get(track)!;
      const key = opts.groupByDomain ? domain : '__flat__';
      if (!domMap.has(key)) domMap.set(key, []);
      domMap.get(key)!.push(row);
    }
  }

  // 2. 정렬 + 구조화
  const tracks: TrackGroup[] = [...trackMap.entries()]
    .map(([track, domMap]) => {
      const domains: DomainGroup[] = [...domMap.entries()].map(([domain, rows]) => {
        rows.sort((a, b) => a.taskId.localeCompare(b.taskId, 'ko'));   // 업무 ID 순 (R3.1, Q5)
        return { domain, taskCount: rows.length, rows };
      });
      domains.sort(byDomainOrder);                                      // 도메인 번호 순, 미지정 뒤 (Q4)
      const allRows = domains.flatMap((d) => d.rows);
      return { track, period: computeTrackPeriod(allRows), domains, rows: allRows };
    })
    .sort(byTrackName);                                                 // Track명 순, 미지정 뒤 (Q3)

  return { tracks };
}
```

정렬 규칙:
- **Track(Q3)**: `localeCompare('ko')` 기준 오름차순, `'미지정'`은 항상 맨 뒤.
- **도메인(Q4)**: 도메인명 선두 숫자 추출하여 숫자 우선 정렬, 숫자 없으면 문자열 비교, `'미지정'` 맨 뒤. (칸반보드의 `'미지정'` 뒤 배치 규칙과 일관)
- **업무 ID(Q5)**: `taskId.localeCompare('ko')`.

### 다중 Track 뱃지 분류 (classifyBadge)

```typescript
const REVISE_NAMES = new Set(['Flow Revise', 'SB Revise', 'Figma Revise']);

export function classifyBadge(t: SbfTicket): BadgeKind | null {
  if (REVISE_NAMES.has(t.milestone.standardName)) return 'review';  // 완료 후 Review 재정의
  if (t.originalStatus === '제외') return 'move';                    // 취소 후 이동
  return null;
}
```
`'review'` → "Review" 라벨(주황 계열), `'move'` → "이동" 라벨(회색/빨강 계열). 두 뱃지는 서로 다른 라벨·색상으로 구분한다(R8.2).

## 날짜 → 픽셀 매핑 (타임라인 스케일)

### 범위 산정 (Q7)

```typescript
const PADDING_DAYS = 3;                       // 좌우 소폭 패딩 (Q7)
const PX_PER_DAY_WEEK = 12;                   // 주 단위 기본 스케일 (Q8, 고정)
const PX_PER_DAY_MONTH = 4;                   // 월 단위 기본 스케일

export function computeTimeScale(tree: TimelineTree, unit: TimeUnit): TimeScale {
  // 전체 트리의 모든 막대에서 min start, max end 산출
  let minMs = Infinity, maxMs = -Infinity;
  for (const tr of tree.tracks)
    for (const row of tr.rows)
      for (const bar of row.bars) {
        // parseLocalDate: 'YYYY-MM-DD'를 로컬 자정으로 파싱 (UTC 해석에 의한 하루 밀림 방지)
        minMs = Math.min(minMs, parseLocalDate(bar.start).getTime());
        maxMs = Math.max(maxMs, parseLocalDate(bar.end).getTime());
      }

  if (!isFinite(minMs)) {                     // 유효 막대 전무
    const today = startOfDay(new Date());
    return { rangeStart: today, rangeEnd: today, pxPerDay: 1, ticks: [], totalWidth: 0 };
  }

  const rangeStart = addDays(new Date(minMs), -PADDING_DAYS);
  const rangeEnd   = addDays(new Date(maxMs),  PADDING_DAYS);
  const pxPerDay   = unit === 'week' ? PX_PER_DAY_WEEK : PX_PER_DAY_MONTH;
  const ticks      = generateTicks(rangeStart, rangeEnd, unit, pxPerDay);
  const totalWidth = durationInDays(rangeStart, rangeEnd) * pxPerDay;
  return { rangeStart, rangeEnd, pxPerDay, ticks, totalWidth };
}
```

### 좌표 계산 공식 (R6.1)

```typescript
// 'YYYY-MM-DD' 문자열을 로컬 자정 Date로 파싱 (UTC 해석 방지, 하루 밀림 방지)
// 원칙 4 준수: 표시 값은 원본 문자열을 쓰고, 이 함수는 픽셀 계산 전용
function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);   // 로컬 타임존 자정
}

// 일수 차이 (자정 기준, 정수)
function durationInDays(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86_400_000);
}

export function dateToX(date: Date, scale: TimeScale): number {
  return durationInDays(scale.rangeStart, date) * scale.pxPerDay;
}

export function durationToWidth(start: Date, end: Date, scale: TimeScale): number {
  // 종료일 포함(inclusive) → 최소 1일 폭 보장
  const days = durationInDays(start, end) + 1;
  return Math.max(days, 1) * scale.pxPerDay;
}
```

- 막대 CSS: `left = dateToX(start)`, `width = durationToWidth(start, end)`, `position: absolute`.
- 단조성: `date1 <= date2 ⇒ dateToX(date1) <= dateToX(date2)` (property로 검증).
- `dateToX(rangeStart) === 0`.

### 눈금 생성 (generateTicks, R5.1)

```typescript
export function generateTicks(rangeStart, rangeEnd, unit, pxPerDay): TimelineTick[] {
  const ticks: TimelineTick[] = [];
  let cursor = unit === 'week'
    ? startOfWeek(rangeStart)   // 주 시작(월요일)로 정렬
    : startOfMonth(rangeStart); // 월 1일로 정렬
  while (cursor <= rangeEnd) {
    ticks.push({
      date: cursor,
      x: durationInDays(rangeStart, cursor) * pxPerDay,
      label: unit === 'week' ? formatMD(cursor) : formatYM(cursor),
    });
    cursor = unit === 'week' ? addDays(cursor, 7) : addMonths(cursor, 1);
  }
  return ticks;
}
```
불변식: 반환 눈금은 `date` 오름차순, 각 눈금 `x`는 단조 증가.

### 오늘 날짜선 (computeTodayMarker, R5.4)

```typescript
export function computeTodayMarker(today: Date, scale: TimeScale): number | null {
  const d = startOfDay(today);
  if (d < scale.rangeStart || d > scale.rangeEnd) return null;  // 범위 밖 미표시
  return dateToX(d, scale);
}
```

## multi-lane 레인 배치 알고리즘

한 업무 ID 행에서 막대들의 날짜가 겹치면 서로 다른 레인(가로 줄)에 배치한다. Greedy interval scheduling(구간 채색)으로, 시작일 오름차순 정렬 후 각 막대를 "끝난 레인 중 가장 먼저 비는 곳"에 배치한다.

```typescript
export function packLanes(bars: TimelineBar[]): { placed: PlacedBar[]; laneCount: number } {
  // 시작일 오름차순, 동률이면 종료일 오름차순
  const sorted = [...bars].sort((a, b) =>
    a.start === b.start ? a.end.localeCompare(b.end) : a.start.localeCompare(b.start)
  );

  const laneEnds: string[] = [];  // 각 레인이 점유 중인 마지막 종료일
  const placed: PlacedBar[] = [];

  for (const bar of sorted) {
    // 이 막대의 시작이 종료일보다 뒤인(=겹치지 않는) 첫 레인 탐색
    let lane = laneEnds.findIndex((endDate) => bar.start > endDate);
    if (lane === -1) {
      lane = laneEnds.length;      // 새 레인 생성
      laneEnds.push(bar.end);
    } else {
      laneEnds[lane] = bar.end;    // 기존 레인 갱신
    }
    placed.push({ bar, laneIndex: lane });
  }
  return { placed, laneCount: laneEnds.length };
}
```

겹침 판정: 두 막대 `[s1,e1]`, `[s2,e2]`가 겹친다 ⇔ `s1 <= e2 && s2 <= e1` (경계 포함). 위 알고리즘은 `bar.start > endDate`(엄격 부등호)로 판정하므로 경계 접촉(한 막대 종료일 == 다음 막대 시작일)도 겹침으로 간주해 분리한다.

행 높이(동적, R7.1): `rowHeight = laneCount * (BAR_HEIGHT + LANE_GAP) + ROW_PADDING`.

불변식:
- 같은 레인에 배치된 임의의 두 막대는 겹치지 않는다.
- `laneCount >= 최대 동시 겹침 수`(정확히는 인터벌 그래프 채색 하한과 일치).

## 간트 막대(GanttBar) 설계

```typescript
function GanttBar({ placed, scale, onHover, onLeave }: GanttBarProps) {
  const { bar, laneIndex } = placed;
  const left = dateToX(parseDate(bar.start), scale);
  const width = durationToWidth(parseDate(bar.start), parseDate(bar.end), scale);
  const top = laneIndex * (BAR_HEIGHT + LANE_GAP);
  const colorClass = getBarColorClass(bar.columnId);   // 공용 색상 모듈

  return (
    <div
      className={`absolute rounded text-[10px] truncate ${colorClass} ${bar.isRevise ? 'border-dashed border-2' : ''}`}
      style={{ left, width, top, height: BAR_HEIGHT }}
      onMouseEnter={(e) => onHover(buildTooltipModel(bar.ticket), e)}
      onMouseLeave={onLeave}
    >
      {bar.badge && <BadgeChip kind={bar.badge} />}
      <span>{bar.ticket.milestone.standardName}</span>
    </div>
  );
}
```

- **날짜 없음/이상 미표시**: `hasValidPlanDates`를 통과한 막대만 `bars`에 들어오므로 GanttBar 단계에는 유효 막대만 도달한다(R6.1, Q2).
- **Revise 별도 막대**: Revise 티켓도 각각 독립 `SbfTicket`이므로 별도 막대로 자연히 표현된다(R6.3). Revise는 점선 테두리로 시각 구분.
- **다중 Track 뱃지**: `bar.badge`가 `'review'`/`'move'`이면 "Review"/"이동" 칩을 막대 좌측에 표시(R8.2).

## Correctness Properties

*프로퍼티(property)는 시스템의 모든 유효한 실행에 대해 참이어야 하는 특성이나 동작을 뜻하며, 시스템이 무엇을 해야 하는지에 대한 형식적 진술이다. 프로퍼티는 사람이 읽는 명세와 기계가 검증 가능한 정합성 보증 사이의 다리 역할을 한다.*

아래 프로퍼티는 prework 분석 후 중복 제거(reflection)를 거쳤다. `dateToX` 단조성 프로퍼티가 오늘 날짜선의 좌표 정확성을 함의하므로 today marker는 "범위 밖 null" 부분만 별도 검증한다. 계층 리프 소속과 다중 Track 행 배정은 하나의 계층 무결성 프로퍼티로 통합한다.

### Property 1: 계층 변환은 유효 막대 행을 보존하고 올바른 Track에 배정한다

*For any* TaskIdGroup 배열에 대해, `buildTimelineHierarchy` 결과의 모든 TaskIdRow는 (a) 정확히 하나의 (Track, 도메인) 그룹에 속하고, (b) 그 행의 모든 막대 티켓의 `track` 값은 행의 `track`과 일치하며, (c) 도메인 내 행은 업무 ID 오름차순으로 정렬된다.

**Validates: Requirements 3.1, 8.1**

### Property 2: 분과 그룹 토글은 표시 행 수를 보존한다

*For any* TaskIdGroup 배열에 대해, `groupByDomain=true`로 만든 트리와 `groupByDomain=false`로 만든 트리는 리프 TaskIdRow의 총 개수가 동일하다.

**Validates: Requirements 3.4**

### Property 3: Track 기간은 유효 날짜의 최소/최대와 일치한다

*For any* TaskIdRow 배열에 대해, `computeTrackPeriod` 결과가 non-null이면 `start`는 모든 유효 막대 시작일 중 최소이고 `end`는 모든 유효 막대 종료일 중 최대이며, 유효 막대가 하나도 없으면 결과는 null이다.

**Validates: Requirements 3.2**

### Property 4: 날짜→x 매핑은 단조 증가하고 기준점이 0이다

*For any* TimeScale과 두 날짜 `d1 <= d2`에 대해, `dateToX(d1) <= dateToX(d2)`이고 `dateToX(rangeStart) === 0`이다.

**Validates: Requirements 6.1**

### Property 5: 기간→폭은 양수이고 종료일 포함이다

*For any* `start <= end`인 날짜 쌍과 TimeScale에 대해, `durationToWidth(start, end)`는 1일 이상의 폭(`>= pxPerDay`)을 반환하며, `end`가 커질수록 폭은 단조 증가한다.

**Validates: Requirements 6.1**

### Property 6: 눈금은 오름차순이며 범위를 벗어나지 않는다

*For any* 날짜 범위와 단위(week/month)에 대해, `generateTicks`가 반환한 눈금의 `date`는 순증가하고, 각 눈금의 `x`는 순증가하며, 모든 눈금은 정렬된 단위 경계(주 시작/월 1일)에 위치한다.

**Validates: Requirements 5.1, 5.2**

### Property 7: 오늘 날짜선은 범위 안에서만 표시된다

*For any* today와 TimeScale에 대해, today가 `[rangeStart, rangeEnd]` 범위 내이면 `computeTodayMarker`는 `dateToX(today)`와 동일한 값을 반환하고, 범위 밖이면 null을 반환한다.

**Validates: Requirements 5.4**

### Property 8: 같은 레인의 막대는 겹치지 않는다

*For any* 막대(구간) 집합에 대해, `packLanes` 결과에서 동일한 `laneIndex`를 가진 임의의 두 막대는 날짜 구간이 겹치지 않으며, `laneCount`는 최대 동시 겹침 수 이상이다.

**Validates: Requirements 7.1**

### Property 9: 다중 Track 뱃지 분류는 규칙을 따른다

*For any* SbfTicket에 대해, milestone standardName이 Revise 계열(Flow/SB/Figma Revise)이면 `classifyBadge`는 `'review'`를 반환하고, Revise가 아니면서 originalStatus가 '제외'이면 `'move'`를 반환하며, 둘 다 아니면 null을 반환한다.

**Validates: Requirements 8.2**

### Property 10: 필터 결과는 필터 조건을 만족한다

*For any* TaskIdGroup 배열과 TimelineFilter에 대해, `applyTimelineFilter` 결과에 남은 모든 티켓은 지정된 WBS/SKT·B 담당자 및 업무 ID 부분일치 조건을 모두 만족하며, 모든 필터 필드가 비어 있으면 결과는 입력 티켓 전체와 동일하다(항등).

**Validates: Requirements 10.1**

### Property 11: 툴팁 모델은 필수 필드를 포함하고 지연을 제외한다

*For any* SbfTicket에 대해, `buildTooltipModel` 결과는 Milestone명, Jira Key, 원본상태, 분석상태, 계획시작일, 계획종료일, WBS 담당자, SKT/B 담당자를 모두 포함하고, 지연(delayDays) 정보는 포함하지 않는다.

**Validates: Requirements 9.1**

## Error Handling

- **날짜 없음/이상(Q1, Q2)**: `hasValidPlanDates`가 `planStartDate == null || planEndDate == null || start > end`를 걸러낸다('YYYY-MM-DD' 형식은 문자열 사전순 비교가 날짜순과 일치하므로 문자열 비교로 판정). 이런 티켓은 막대로 생성되지 않으며(미표시), 별도 강조 없이 조용히 제외한다. **원본 날짜 문자열은 어떤 경우에도 변형하지 않는다.**
- **유효 막대 전무 Track(R3.2)**: `computeTrackPeriod`가 null 반환 → Track 헤더 기간은 "-"로 표시.
- **날짜 파싱 실패**: `parseLocalDate` 결과가 Invalid Date(NaN)이면 유효하지 않은 것으로 간주하여 `hasValidPlanDates`에서 false 처리(방어적). 표시 문자열은 원본을 그대로 두고 막대만 미표시.
- **빈 데이터/미준비(R13.2)**:
  - `!isReady` → "파일을 업로드하면 타임라인이 표시됩니다." Empty State.
  - `isReady && tree.tracks.length === 0` (필터 무관) → "표시할 데이터가 없습니다."
  - 필터로 인해 빈 경우 → "필터 조건에 맞는 데이터가 없습니다." (필터 초기화 안내).
- **도메인/Track 빈 값**: `domain || '미지정'`, `track || '미지정'`으로 정규화(R2.2).
- **오늘 날짜 범위 밖(R5.4)**: `computeTodayMarker` null → 마커 미렌더.

## Testing Strategy

Vitest(`vitest run`)와 fast-check(이미 `devDependencies`에 존재)를 사용한다. 테스트는 순수 로직 모듈에 집중하고, React 컴포넌트는 상태 전이 예시 위주로 최소화한다.

### 이중 테스트 접근

**속성 테스트(property test)** — `timelineLayout.ts`의 순수 함수 대상. `src/core/sbf/__tests__/timelineLayout.test.ts`.
- fast-check `fc.property` 사용, 각 프로퍼티당 **최소 100회 반복**(`{ numRuns: 100 }`).
- 각 테스트에 태그 주석: `// Feature: milestone-timeline, Property {번호}: {제목}`.
- 각 correctness property를 **단일** 속성 테스트로 구현(Property 1~11).
- 생성기(generator) 설계:
  - `SbfTicket` 생성기: track, domain, milestone.standardName(정상/Revise 혼합), originalStatus('제외' 포함), planStartDate/planEndDate(null / 정상 / start>end 이상 케이스 포함 — Q2/Edge 커버), 담당자 문자열.
  - `TimeScale` 생성기: 랜덤 rangeStart, pxPerDay(양수), unit.
  - 구간 집합 생성기(레인 배치용): 겹침/비겹침/경계접촉이 섞이도록.

**단위/예시 테스트** — 구체 시나리오·엣지·에러 조건.
- `hasValidPlanDates`: null, start>end, 정상 경계값(start==end) 케이스.
- 정렬 규칙: '미지정' Track/도메인이 맨 뒤로 가는지, 도메인 번호 순 정렬.
- 상태 전이(예시): 전체 닫기 → collapsed set에 모든 그룹 포함, 전체 펼치기 → 빈 set(R3.5).
- Empty/Loading 렌더(R13.2): `isReady=false`, 빈 트리.

### PBT를 적용하지 않는 부분

- **컴포넌트 렌더링/sticky 레이아웃(R4.3, R5.3)**: CSS sticky 동작은 브라우저 기능으로, 스냅샷/시각 검증 영역. 단위 테스트 대상 아님.
- **hover 팝오버 위치(R9.1 UI)**: 마우스 이벤트 좌표 기반 위치는 예시 테스트/수동 확인.
- **외부 라이브러리 미사용(R12.1)**: 의존성 목록 확인(코드 리뷰), 자동화 테스트 없음.
- **성능 useMemo(R13.3)**: 메모이제이션 존재 여부는 코드 리뷰로 검증하며, 계산 정확성은 위 속성 테스트가 담당.

### 회귀 방지

- `milestoneColors.ts` 추출 후 기존 `DomainKanbanView` 동작이 바뀌지 않아야 한다. `resolveColumn`이 기존 `getColumnForTicket`과 동일 결과를 내는지 확인하는 회귀 테스트(대표 milestone/상태 조합)를 추가한다.
- 기존 `src/__tests__/sbf/sbfIntegration.test.ts`가 계속 통과하는지 전체 `vitest run`으로 확인한다.

## 왼쪽 고정 컬럼 + sticky 레이아웃 (설계 결정)

**CSS 구조 트레이드오프 검토**

| 방식 | 장점 | 단점 |
|------|------|------|
| `<table>` + `position: sticky` | 칸반보드가 이미 사용(일관성), 행 정렬 자동 | 셀 내부 absolute 막대 배치와 동적 행 높이 제어가 까다로움 |
| flex/grid + absolute | 막대 absolute 배치와 자연스럽게 결합, 행 높이 동적 제어 용이 | 좌/우 컬럼 스크롤 동기화를 직접 관리 필요 |

**권장안: 좌우 2영역 flex 레이아웃 + 우측 내부 absolute 막대.**

```
TimelineCanvas (overflow-x: auto)
└─ 행 컨테이너 (display: flex)
   ├─ LeftFixedCell   (position: sticky; left: 0; z-index 상단; 고정 폭 예: 240px)
   │    업무ID / 업무명 / 현재 Milestone (+ 그룹 해제 시 도메인 라벨, Q9)
   └─ LaneArea        (position: relative; width: scale.totalWidth)
        └─ GanttBar   (position: absolute; left/width/top 계산값)
```

- **왼쪽 sticky(R4.3)**: `LeftFixedCell`에 `sticky left-0`, 가로 스크롤 시 좌측 고정.
- **날짜 헤더 sticky(R5.3)**: `TimelineHeader`에 `sticky top-0`, 세로 스크롤 시 상단 고정. 헤더 좌상단 코너 셀은 `sticky top-0 left-0`로 이중 고정.
- z-index: 코너(30) > 헤더/좌측 컬럼(20) > 막대(10).
- 행 높이는 `packLanes`의 `laneCount`로 동적 계산해 좌우 영역에 동일 적용(정렬 유지).

## Toolbar / 필터 / 접기·펼치기 (상태 관리)

- **월/주 전환(R5.2)**: `unit` 토글 버튼. 변경 시 `computeTimeScale` useMemo가 재계산되어 막대 위치/폭 갱신. 기본값 `'week'`.
- **분과 그룹 해제(R3.4, Q9)**: `groupByDomain` 토글. OFF면 도메인 헤더 없이 행 나열하고, 각 행에 도메인명을 작은 라벨로 병기.
- **전체 펼치기/닫기(R3.5)**: `collapsed` Set을 비우거나 모든 그룹 키로 채운다. 그룹 키는 `` `track:${track}` ``, `` `domain:${track}/${domain}` `` 형태로 유일성 확보. 접힌 그룹은 하위 렌더 스킵(R13.3).
- **필터(R10.1, Q11)**: `TimelineFilterPanel`은 칸반 `FilterPanel` UI 패턴(WBS/SKT·B 담당자, 업무 ID input + 초기화 버튼)을 재사용하되 **탭 로컬 state**로 관리(전역 미공유).

## Requirement 커버리지 요약

| Requirement | 반영 위치 |
|-------------|-----------|
| R1 탭 배치 | `TabNavigation.TABS`에 sbf-task-id 다음/domain-kanban 앞 삽입, `App.tsx` lazy import + 조건부 렌더 |
| R2 데이터 소스 | `useSbfAnalysis().taskIdGroups` 재사용, domain 빈값 '미지정' |
| R3 3단 계층 | `buildTimelineHierarchy`, TrackGroup/DomainGroup/TaskIdRow, 토글/펼치기 상태 |
| R4 왼쪽 고정 컬럼 | LeftFixedCell(sticky), currentMilestone 재사용 |
| R5 타임라인 | `computeTimeScale`, `generateTicks`, 월/주 토글, 헤더 sticky, todayMarker |
| R6 간트 막대 | GanttBar absolute, `getBarColorClass`, `hasValidPlanDates`, Revise 별도 막대 |
| R7 multi-lane | `packLanes`, 동적 행 높이 |
| R8 다중 Track | Track별 행 분할, `classifyBadge` 뱃지 |
| R9 툴팁 | `buildTooltipModel`, TimelineTooltip 팝오버 |
| R10 필터 | `applyTimelineFilter`, TimelineFilterPanel |
| R11 읽기 전용 | 드래그/수정 UI 없음, 조회 상호작용만 |
| R12 구현 방식 | 외부 라이브러리 없음, Tailwind + absolute |
| R13 UI/UX | 디자인 재사용, Empty/Loading, useMemo + lazy 렌더 |
| R14 Open Questions | Q2/Q3/Q4/Q7/Q8/Q9/Q11 기본값 채택 |



