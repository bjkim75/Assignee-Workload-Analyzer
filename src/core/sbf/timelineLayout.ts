import type { SbfTicket, TaskIdGroup } from './types';
import { resolveColumn } from './milestoneColors';

// ============================================================
// Milestone Timeline - 순수 레이아웃 로직: 타입 및 상수 정의
// (함수 구현은 이후 task에서 진행)
// ============================================================

// ===== 뱃지 종류 =====
/** 다중 Track 중복 케이스 뱃지: 'review'(완료 후 Review 재정의) | 'move'(취소 후 이동) */
export type BadgeKind = 'review' | 'move';

// ===== 계층 모델 =====

/** 간트 막대: 하나의 Milestone 티켓을 계획시작일~계획종료일 구간으로 표현 */
export interface TimelineBar {
  ticket: SbfTicket;
  /** 색상 결정용 논리 컬럼 id */
  columnId: string;
  /** Revise 계열 여부 */
  isRevise: boolean;
  /** 'YYYY-MM-DD' (유효 검증 통과한 원본 문자열) */
  start: string;
  /** 'YYYY-MM-DD' (유효 검증 통과한 원본 문자열) */
  end: string;
  /** 다중 Track 케이스 뱃지 (없으면 null) */
  badge: BadgeKind | null;
}

/** 업무 ID 행 (특정 Track에 속하는 막대들의 모음) */
export interface TaskIdRow {
  taskId: string;
  taskName: string;
  currentMilestone: string | null;
  /** 그룹 해제 시 행 라벨 병기용 모듈 */
  module: string;
  /** 이 행이 속한 Track */
  track: string;
  /** 이 Track에 속한 막대만 (계획일정 있는 티켓) */
  bars: TimelineBar[];
  /** 계획시작일/종료일이 없는(일정 미정) 티켓들 — 타임라인 우측 별도 영역에 표시 */
  unscheduled: TimelineBar[];
  /** 현재 Milestone(Revise 계열)에 해당하는 티켓이 정의된 Track 목록 (없으면 빈 배열).
   *  Revise 추적용: 본체 행에서도 Revise가 실제 정의된 Track을 표시하기 위함. */
  reviseTracks: string[];
}

/** 모듈 그룹 */
export interface ModuleGroup {
  module: string;
  taskCount: number;
  rows: TaskIdRow[];
}

/** Track(분과) 그룹 */
export interface TrackGroup {
  track: string;
  /** 최소 계획시작일 ~ 최대 계획종료일, 유효 막대 없으면 null */
  period: { start: string; end: string } | null;
  /** groupByModule=false면 단일 '__flat__' 그룹에 전체 행 */
  modules: ModuleGroup[];
  /** 그룹 해제 시 평면 행 목록 */
  rows: TaskIdRow[];
}

/** 타임라인 계층 트리 (최상위) */
export interface TimelineTree {
  tracks: TrackGroup[];
}

// ===== 스케일 모델 =====

/** 날짜 축 단위 */
export type TimeUnit = 'week' | 'month';

/** 날짜 눈금 */
export interface TimelineTick {
  date: Date;
  x: number;
  /** 주: 'MM/DD', 월: 'YYYY-MM' */
  label: string;
}

/** 타임라인 스케일 (날짜→픽셀 매핑 정보) */
export interface TimeScale {
  /** min 계획시작일 - 패딩 */
  rangeStart: Date;
  /** max 계획종료일 + 패딩 */
  rangeEnd: Date;
  pxPerDay: number;
  ticks: TimelineTick[];
  /** 전체 타임라인 픽셀 폭 */
  totalWidth: number;
}

// ===== 필터 =====

/** 타임라인 필터 조건 */
export interface TimelineFilter {
  wbsAssignee: string;
  sktbAssignee: string;
  sbfTaskId: string;
}

// ===== 레인 배치 =====

/** 레인에 배치된 막대 */
export interface PlacedBar {
  bar: TimelineBar;
  laneIndex: number;
}

// ===== 툴팁 =====

/** 툴팁 표시 모델 (delayDays는 의도적으로 제외) */
export interface TooltipModel {
  milestoneName: string;
  jiraKey: string;
  originalStatus: string;
  analysisStatus: string;
  planStart: string;
  planEnd: string;
  wbsAssignee: string;
  sktbAssignee: string;
}

// ============================================================
// 상수
// ============================================================

/** 타임라인 좌우 소폭 패딩 (일수) */
export const PADDING_DAYS = 3;

/** 주 단위 기본 스케일 (px/day) */
export const PX_PER_DAY_WEEK = 10;

/** 월 단위 기본 스케일 (px/day) */
export const PX_PER_DAY_MONTH = 4;

// ============================================================
// 날짜 파싱/계산 내부 유틸 (픽셀 계산 전용)
//
// 날짜 원본 보존 원칙:
//   - planStartDate/planEndDate 등 "표시 값"은 원본 'YYYY-MM-DD' 문자열을
//     그대로 사용한다. 아래 유틸은 막대의 화면상 픽셀 위치(일수 차이)를
//     구하기 위한 내부 계산 전용이며, 표시 문자열을 만들어내지 않는다.
//     (formatMD/formatYM는 날짜 축 눈금 라벨 전용)
//   - 'YYYY-MM-DD'는 반드시 로컬 자정으로 파싱한다. Date.parse('YYYY-MM-DD')/
//     new Date('YYYY-MM-DD')는 UTC로 해석되어 로컬 타임존에서 하루 밀림이
//     발생하므로 사용하지 않는다.
//
// noUnusedLocals가 켜져 있어 아직 소비되지 않는 유틸이 미사용 에러를 내지
// 않도록 export 한다. 이후 task(4.x/5.x 등)에서 사용된다.
// ============================================================

/** 하루의 밀리초 */
const MS_PER_DAY = 86_400_000;

/**
 * 'YYYY-MM-DD' 문자열을 로컬 자정 Date로 파싱한다.
 * 반드시 연/월/일을 직접 분해하여 `new Date(y, m-1, d)`로 생성한다.
 * (Date.parse('YYYY-MM-DD') / new Date('YYYY-MM-DD')는 UTC 해석으로
 *  하루 밀림이 생기므로 절대 사용하지 않는다.)
 */
export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** 시/분/초/밀리초를 0으로 맞춘 로컬 자정 Date를 반환한다. */
export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** n일 더한 Date를 반환한다 (음수 가능). */
export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** n개월 더한 Date를 반환한다 (음수 가능). */
export function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, d.getDate());
}

/** 해당 주의 시작(월요일) 자정을 반환한다. */
export function startOfWeek(d: Date): Date {
  const base = startOfDay(d);
  // getDay(): 0=일 ~ 6=토. 월요일 기준 오프셋으로 변환 (월=0 ... 일=6)
  const offset = (base.getDay() + 6) % 7;
  return addDays(base, -offset);
}

/** 해당 월의 1일 자정을 반환한다. */
export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** 자정 기준 정수 일수 차이 (b - a). */
export function durationInDays(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / MS_PER_DAY);
}

/** 날짜 축 눈금 라벨용 'MM/DD' 포맷. */
export function formatMD(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${mm}/${dd}`;
}

/** 날짜 축 눈금 라벨용 'YYYY-MM' 포맷. */
export function formatYM(d: Date): string {
  const yyyy = String(d.getFullYear()).padStart(4, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

// ============================================================
// 유효성 / 뱃지 분류 순수 함수
// ============================================================

/**
 * 유효한 계획 날짜 쌍인지 판정한다.
 *
 * - `planStartDate`와 `planEndDate`가 둘 다 존재(non-null, non-empty)하고,
 *   `planStartDate <= planEndDate`이면 true.
 * - 'YYYY-MM-DD' 형식은 문자열 사전순 비교가 날짜순과 일치하므로 문자열 비교로 판정한다.
 * - null/빈 문자열이거나 start > end면 false.
 * - 방어적으로 Invalid Date(파싱 불가)도 false 처리한다.
 */
export function hasValidPlanDates(t: SbfTicket): boolean {
  const start = t.planStartDate;
  const end = t.planEndDate;
  // 둘 다 존재(non-null, non-empty)해야 한다.
  if (!start || !end) return false;
  // 'YYYY-MM-DD' 사전순 비교 = 날짜순 비교
  if (start > end) return false;
  // 방어적 Invalid Date 배제 (형식 이상 값 방어)
  if (Number.isNaN(parseLocalDate(start).getTime())) return false;
  if (Number.isNaN(parseLocalDate(end).getTime())) return false;
  return true;
}

/** Revise 계열 milestone standardName 집합 */
const REVISE_NAMES = new Set(['Flow Revise', 'SB Revise', 'Figma Revise']);

/**
 * 다중 Track 중복 케이스 뱃지를 분류한다.
 *
 * - milestone.standardName이 Revise 계열('Flow Revise'/'SB Revise'/'Figma Revise')이면
 *   `'review'`(완료 후 Review 재정의)를 반환한다.
 * - Revise가 아니면서 originalStatus === '제외'이면 `'move'`(취소 후 이동)를 반환한다.
 * - 둘 다 아니면 null.
 */
export function classifyBadge(t: SbfTicket): BadgeKind | null {
  if (REVISE_NAMES.has(t.milestone.standardName)) return 'review';
  if (t.originalStatus === '제외') return 'move';
  return null;
}

// ============================================================
// 필터
// ============================================================

/**
 * 단일 티켓이 필터 조건을 만족하는지 판정한다 (부분일치, 대소문자 무시).
 *
 * 칸반보드 `matchesFilter` 패턴 재사용:
 *   - 비어 있지 않은 필드만 검사한다.
 *   - `wbsAssignee`/`sktbAssignee`/`sbfTaskId`를 소문자로 비교하여 부분일치(`includes`)를 요구한다.
 */
function matchesTimelineFilter(ticket: SbfTicket, f: TimelineFilter): boolean {
  const wbs = f.wbsAssignee.toLowerCase();
  const sktb = f.sktbAssignee.toLowerCase();
  const taskId = f.sbfTaskId.toLowerCase();

  if (wbs && !ticket.wbsAssignee.toLowerCase().includes(wbs)) return false;
  if (sktb && !ticket.sktbAssignee.toLowerCase().includes(sktb)) return false;
  if (taskId && !ticket.sbfTaskId.toLowerCase().includes(taskId)) return false;
  return true;
}

/**
 * TaskIdGroup 배열에 타임라인 필터를 적용한다 (불변, 원본 미변형).
 *
 * 동작(Property 10, R10.1):
 *   - 각 그룹의 tickets를 필터 조건(WBS/SKT·B 담당자, 업무 ID 부분일치·대소문자 무시)에
 *     맞는 티켓만 남겨 새 그룹을 만든다.
 *   - 필터 적용 후 tickets가 0개가 된 그룹은 결과에서 제외한다.
 *   - 모든 필터 필드가 비어 있으면 입력 그룹을 그대로 반환한다(항등 - 내용 동일).
 *   - 원본 groups/tickets 배열을 변형하지 않는다.
 */
export function applyTimelineFilter(groups: TaskIdGroup[], f: TimelineFilter): TaskIdGroup[] {
  // 모든 필터 필드가 비어 있으면 항등 (입력 전체 반환)
  const hasFilter = f.wbsAssignee !== '' || f.sktbAssignee !== '' || f.sbfTaskId !== '';
  if (!hasFilter) return groups;

  const result: TaskIdGroup[] = [];
  for (const g of groups) {
    const tickets = g.tickets.filter((t) => matchesTimelineFilter(t, f));
    if (tickets.length === 0) continue; // 빈 그룹 제외
    // 원본 그룹을 변형하지 않고 tickets만 교체한 새 그룹 생성
    result.push({ ...g, tickets });
  }
  return result;
}

// ============================================================
// 계층 변환 및 Track 기간
// ============================================================

/**
 * TaskIdRow 배열의 모든 유효 막대에서 Track 기간(최소 시작 ~ 최대 종료)을 구한다.
 *
 * 동작(Property 3, R3.2):
 *   - rows의 각 행의 bars에서 start/end를 수집한다. bars에는 이미 hasValidPlanDates를
 *     통과한 막대만 들어 있으므로(buildTimelineHierarchy에서 필터), 여기서는 존재하는
 *     막대의 start/end를 그대로 min/max 집계한다.
 *   - start는 'YYYY-MM-DD' 문자열 사전순 최소값, end는 사전순 최대값.
 *     ('YYYY-MM-DD' 사전순 비교 = 날짜순 비교이므로 원본 문자열을 그대로 비교한다.)
 *   - 유효 막대가 하나도 없으면 null.
 *   - 날짜 원본 보존: 반환하는 start/end는 원본 문자열 그대로이며 어떤 변환도 하지 않는다.
 */
export function computeTrackPeriod(rows: TaskIdRow[]): { start: string; end: string } | null {
  let minStart: string | null = null;
  let maxEnd: string | null = null;

  for (const row of rows) {
    for (const bar of row.bars) {
      if (minStart === null || bar.start < minStart) minStart = bar.start;
      if (maxEnd === null || bar.end > maxEnd) maxEnd = bar.end;
    }
  }

  if (minStart === null || maxEnd === null) return null;
  return { start: minStart, end: maxEnd };
}

/**
 * 모듈명 선두 숫자를 추출한다. 없으면 null.
 * 예: '3.판매' → 3, '[2]주문' → 2, '판매' → null
 */
function leadingModuleNumber(module: string): number | null {
  const m = module.match(/\d+/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isNaN(n) ? null : n;
}

/**
 * 모듈 정렬 비교자 (Q4).
 *   - '미지정'은 항상 맨 뒤.
 *   - 선두 숫자가 있는 모듈은 숫자 오름차순 우선.
 *   - 한쪽만 숫자가 있으면 숫자 있는 쪽이 앞.
 *   - 둘 다 숫자 없으면 문자열 localeCompare('ko').
 */
function byModuleOrder(a: ModuleGroup, b: ModuleGroup): number {
  if (a.module === '미지정' && b.module === '미지정') return 0;
  if (a.module === '미지정') return 1;
  if (b.module === '미지정') return -1;

  const na = leadingModuleNumber(a.module);
  const nb = leadingModuleNumber(b.module);
  if (na !== null && nb !== null) {
    if (na !== nb) return na - nb;
    return a.module.localeCompare(b.module, 'ko');
  }
  if (na !== null) return -1;
  if (nb !== null) return 1;
  return a.module.localeCompare(b.module, 'ko');
}

/**
 * Track 정렬 비교자 (Q3).
 *   - '미지정'은 항상 맨 뒤.
 *   - 그 외는 Track명 localeCompare('ko') 오름차순.
 */
function byTrackName(a: TrackGroup, b: TrackGroup): number {
  if (a.track === '미지정' && b.track === '미지정') return 0;
  if (a.track === '미지정') return 1;
  if (b.track === '미지정') return -1;
  return a.track.localeCompare(b.track, 'ko');
}

/**
 * taskIdGroups를 Track → 모듈 → 업무 ID 3단 트리로 변환한다.
 *
 * 동작(R3.1/R3.2/R3.3/R3.4/R4.2/R8.1, Property 1/2/3):
 *   - 각 그룹의 tickets를 Track별로 분할한다. 한 업무 ID가 여러 Track에 걸쳐 있으면
 *     Track마다 별도 TaskIdRow를 생성한다(다중 Track 중복 행). track 빈 값은 '미지정'.
 *   - 각 Track의 티켓 중 hasValidPlanDates 통과분만 TimelineBar로 변환한다.
 *     (resolveColumn으로 columnId/isRevise, start/end는 원본 문자열 그대로, classifyBadge로 badge)
 *   - currentMilestone은 TaskIdGroup의 기존 판정값을 재사용한다(중복 구현 금지).
 *   - groupByModule=true면 모듈별로 묶고, false면 '__flat__' 단일 키에 모은다.
 *   - 정렬: 업무 ID는 localeCompare('ko') 오름차순, 모듈은 byModuleOrder, Track은 byTrackName.
 *   - module/track 빈 값은 '미지정'으로 정규화한다.
 *
 * 날짜 원본 보존: bar.start/end는 planStartDate/planEndDate 원본 문자열 그대로 사용한다.
 */
export function buildTimelineHierarchy(
  groups: TaskIdGroup[],
  opts: { groupByModule: boolean }
): TimelineTree {
  // 1. (track) → (module key) → TaskIdRow[] 중첩 맵 구성
  const trackMap = new Map<string, Map<string, TaskIdRow[]>>();

  for (const g of groups) {
    // 현재 Milestone(Revise 계열)에 해당하는 티켓이 실제 정의된 Track 목록 계산.
    // 본체 행에서도 Revise가 이동한 Track을 추적 표시하기 위함.
    const reviseTracks: string[] =
      g.currentMilestone && REVISE_NAMES.has(g.currentMilestone)
        ? [
            ...new Set(
              g.tickets
                .filter((t) => t.milestone.standardName === g.currentMilestone)
                .map((t) => t.track || '미지정')
            ),
          ].sort((a, b) => a.localeCompare(b, 'ko'))
        : [];

    // 그룹의 티켓을 Track별로 분할 (R8.1: 다중 Track이면 Track마다 행 생성)
    const byTrack = new Map<string, SbfTicket[]>();
    for (const t of g.tickets) {
      const track = t.track || '미지정';
      if (!byTrack.has(track)) byTrack.set(track, []);
      byTrack.get(track)!.push(t);
    }

    for (const [track, tickets] of byTrack) {
      const bars: TimelineBar[] = [];
      const unscheduled: TimelineBar[] = [];
      for (const t of tickets) {
        const { columnId, isRevise } = resolveColumn(t.milestone.standardName, t.sbfAnalysisStatus);
        const bar: TimelineBar = {
          ticket: t,
          columnId,
          isRevise,
          // 날짜 원본 보존: 유효하면 원본 문자열, 없으면 빈 문자열(일정 미정)
          start: t.planStartDate ?? '',
          end: t.planEndDate ?? '',
          badge: classifyBadge(t),
        };
        if (hasValidPlanDates(t)) {
          bars.push(bar);
        } else {
          // 계획시작일/종료일이 없는 티켓 → 일정 미정 영역에 표시 (R: 진행상황 파악 목적)
          unscheduled.push(bar);
        }
      }

      const module = g.module || '미지정';
      const row: TaskIdRow = {
        taskId: g.taskId,
        taskName: g.taskName,
        currentMilestone: g.currentMilestone, // 기존 판정 재사용 (R4.2)
        module,
        track,
        bars,
        unscheduled,
        reviseTracks,
      };

      if (!trackMap.has(track)) trackMap.set(track, new Map());
      const moduleMap = trackMap.get(track)!;
      const key = opts.groupByModule ? module : '__flat__';
      if (!moduleMap.has(key)) moduleMap.set(key, []);
      moduleMap.get(key)!.push(row);
    }
  }

  // 2. 정렬 + 구조화
  const tracks: TrackGroup[] = [...trackMap.entries()]
    .map(([track, moduleMap]) => {
      const modules: ModuleGroup[] = [...moduleMap.entries()].map(([module, rows]) => {
        rows.sort((a, b) => a.taskId.localeCompare(b.taskId, 'ko')); // 업무 ID 순 (R3.1, Q5)
        return { module, taskCount: rows.length, rows };
      });
      modules.sort(byModuleOrder); // 모듈 번호 순, 미지정 뒤 (Q4)
      const allRows = modules.flatMap((m) => m.rows);
      return { track, period: computeTrackPeriod(allRows), modules, rows: allRows };
    })
    .sort(byTrackName); // Track명 순, 미지정 뒤 (Q3)

  return { tracks };
}

// ============================================================
// 스케일 / 좌표 (날짜 → 픽셀 매핑)
// ============================================================

/**
 * 트리 전체의 유효 막대 범위로부터 타임라인 스케일을 산출한다 (R5.1/R5.2, Q7/Q8).
 *
 * 동작:
 *   - tree의 모든 Track/행/막대를 순회하여 min start, max end를 구한다.
 *     날짜는 반드시 parseLocalDate로 파싱한다(Date.parse 금지, UTC 하루 밀림 방지).
 *   - 유효 막대가 하나도 없으면(min이 Infinity) 빈 스케일을 반환한다:
 *     { rangeStart=오늘 자정, rangeEnd=동일, pxPerDay=1, ticks=[], totalWidth=0 }.
 *   - rangeStart = minDate - PADDING_DAYS, rangeEnd = maxDate + PADDING_DAYS.
 *   - pxPerDay = unit==='week' ? PX_PER_DAY_WEEK : PX_PER_DAY_MONTH.
 *   - totalWidth = durationInDays(rangeStart, rangeEnd) * pxPerDay.
 *
 * 참고: ticks는 5.2 generateTicks 구현 후 연결한다(현재는 빈 배열).
 */
export function computeTimeScale(tree: TimelineTree, unit: TimeUnit): TimeScale {
  // 전체 트리의 모든 막대에서 min start, max end 산출
  let minMs = Infinity;
  let maxMs = -Infinity;
  for (const tr of tree.tracks) {
    for (const row of tr.rows) {
      for (const bar of row.bars) {
        // parseLocalDate: 'YYYY-MM-DD'를 로컬 자정으로 파싱 (UTC 해석에 의한 하루 밀림 방지)
        minMs = Math.min(minMs, parseLocalDate(bar.start).getTime());
        maxMs = Math.max(maxMs, parseLocalDate(bar.end).getTime());
      }
    }
  }

  // 유효 막대 전무 → 빈 스케일
  if (!Number.isFinite(minMs)) {
    const today = startOfDay(new Date());
    return { rangeStart: today, rangeEnd: today, pxPerDay: 1, ticks: [], totalWidth: 0 };
  }

  const rangeStart = addDays(new Date(minMs), -PADDING_DAYS);
  const rangeEnd = addDays(new Date(maxMs), PADDING_DAYS);
  const pxPerDay = unit === 'week' ? PX_PER_DAY_WEEK : PX_PER_DAY_MONTH;
  const ticks = generateTicks(rangeStart, rangeEnd, unit, pxPerDay);
  const totalWidth = durationInDays(rangeStart, rangeEnd) * pxPerDay;
  return { rangeStart, rangeEnd, pxPerDay, ticks, totalWidth };
}

/**
 * 날짜를 타임라인 x좌표(px)로 변환한다 (R6.1).
 *
 * - x = durationInDays(rangeStart, date) * pxPerDay.
 * - 기준점: dateToX(rangeStart) === 0.
 * - 단조성: date1 <= date2 ⇒ dateToX(date1) <= dateToX(date2).
 */
export function dateToX(date: Date, scale: TimeScale): number {
  return durationInDays(scale.rangeStart, date) * scale.pxPerDay;
}

/**
 * 기간(start~end)을 막대 폭(px)으로 변환한다 (R6.1).
 *
 * - 종료일 포함(inclusive): days = durationInDays(start, end) + 1.
 * - 최소 1일 폭 보장: Math.max(days, 1) * pxPerDay.
 */
export function durationToWidth(start: Date, end: Date, scale: TimeScale): number {
  // 종료일 포함(inclusive) → 최소 1일 폭 보장
  const days = durationInDays(start, end) + 1;
  return Math.max(days, 1) * scale.pxPerDay;
}

// ============================================================
// 눈금 / 오늘 날짜선
// ============================================================

/**
 * 날짜 축 눈금을 생성한다 (R5.1/R5.2, Property 6).
 *
 * 동작(design.md 의사코드):
 *   - cursor는 단위 경계로 정렬한다: 주 단위는 startOfWeek(월요일), 월 단위는 startOfMonth(1일).
 *   - cursor <= rangeEnd 동안 눈금을 추가한다:
 *       { date: cursor, x: durationInDays(rangeStart, cursor) * pxPerDay,
 *         label: 주='MM/DD'(formatMD) | 월='YYYY-MM'(formatYM) }
 *   - 다음 cursor: 주=addDays(cursor, 7), 월=addMonths(cursor, 1).
 *
 * 불변식: 반환 눈금은 date 오름차순, 각 눈금 x는 단조(순) 증가하며,
 *   모든 눈금은 단위 경계(주 시작/월 1일)에 위치한다.
 *   라벨은 표시 전용(formatMD/formatYM)이며 픽셀 계산에 관여하지 않는다.
 */
export function generateTicks(
  rangeStart: Date,
  rangeEnd: Date,
  unit: TimeUnit,
  pxPerDay: number
): TimelineTick[] {
  const ticks: TimelineTick[] = [];
  let cursor = unit === 'week' ? startOfWeek(rangeStart) : startOfMonth(rangeStart);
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

/**
 * 오늘 날짜선의 x좌표를 구한다 (R5.4, Property 7).
 *
 * 동작(design.md 의사코드):
 *   - d = startOfDay(today).
 *   - d가 [rangeStart, rangeEnd] 범위 밖이면 null(범위 밖 미표시).
 *   - 범위 내이면 dateToX(d, scale)를 반환한다.
 */
export function computeTodayMarker(today: Date, scale: TimeScale): number | null {
  const d = startOfDay(today);
  if (d < scale.rangeStart || d > scale.rangeEnd) return null; // 범위 밖 미표시
  return dateToX(d, scale);
}

// ============================================================
// 레인 배치 (multi-lane packing)
// ============================================================

/**
 * 한 업무 ID 행의 막대들을 겹치지 않는 레인(가로 줄)에 배치한다 (R7.1, Property 8).
 *
 * greedy interval scheduling(구간 채색):
 *   - 시작일 오름차순으로 정렬한다. 동률이면 종료일 오름차순.
 *     ('YYYY-MM-DD'는 사전순 비교가 날짜순과 일치하므로 문자열 비교로 정렬한다.)
 *   - laneEnds는 각 레인이 점유 중인 마지막 종료일 목록이다.
 *   - 각 막대에 대해 `bar.start > endDate`(엄격 부등호)를 만족하는 첫 레인을 찾는다.
 *     찾으면 그 레인에 배치하고 laneEnds[lane]=bar.end로 갱신, 없으면(-1) 새 레인을 만든다.
 *   - 엄격 부등호(`>`)이므로 경계 접촉(한 막대 end == 다음 막대 start)도 겹침으로 간주해 분리한다.
 *
 * 불변식:
 *   - 같은 laneIndex의 임의의 두 막대는 날짜 구간이 겹치지 않는다.
 *   - laneCount >= 최대 동시 겹침 수(인터벌 그래프 채색 하한과 일치).
 *
 * 원본 미변형: 입력 bars 배열은 변형하지 않고 [...bars]로 복사 후 정렬한다.
 */
export function packLanes(bars: TimelineBar[]): { placed: PlacedBar[]; laneCount: number } {
  // 시작일 오름차순, 동률이면 종료일 오름차순 (원본 미변형: 복사 후 정렬)
  const sorted = [...bars].sort((a, b) =>
    a.start === b.start ? a.end.localeCompare(b.end) : a.start.localeCompare(b.start)
  );

  const laneEnds: string[] = []; // 각 레인이 점유 중인 마지막 종료일
  const placed: PlacedBar[] = [];

  for (const bar of sorted) {
    // 이 막대의 시작이 종료일보다 뒤인(=겹치지 않는) 첫 레인 탐색 (엄격 부등호: 경계 접촉도 분리)
    let lane = laneEnds.findIndex((endDate) => bar.start > endDate);
    if (lane === -1) {
      lane = laneEnds.length; // 새 레인 생성
      laneEnds.push(bar.end);
    } else {
      laneEnds[lane] = bar.end; // 기존 레인 갱신
    }
    placed.push({ bar, laneIndex: lane });
  }

  return { placed, laneCount: laneEnds.length };
}

// ============================================================
// 툴팁 모델
// ============================================================

/**
 * hover 툴팁 표시 모델을 구성한다 (R9.1, Property 11).
 *
 * 필수 8개 필드를 SbfTicket에서 매핑한다:
 *   - milestoneName: milestone.standardName
 *   - jiraKey: jiraKey가 있으면 그 값, 없으면(빈 문자열) id로 폴백
 *     (칸반보드 등 기존 `ticket.jiraKey || ticket.id` 패턴 재사용)
 *   - originalStatus: 원본 상태 문자열
 *   - analysisStatus: SBF 분석 상태(sbfAnalysisStatus)
 *   - planStart / planEnd: 계획시작/종료일 원본 문자열 그대로, null이면 '-'
 *     (날짜 변환 금지 - 원본 보존 원칙)
 *   - wbsAssignee / sktbAssignee: 담당자
 *
 * 지연(delayDays) 정보는 의도적으로 제외한다 (R9.1 인수 조건, Property 11).
 */
export function buildTooltipModel(t: SbfTicket): TooltipModel {
  return {
    milestoneName: t.milestone.standardName,
    jiraKey: t.jiraKey || t.id,
    originalStatus: t.originalStatus,
    analysisStatus: t.sbfAnalysisStatus,
    planStart: t.planStartDate ?? '-',
    planEnd: t.planEndDate ?? '-',
    wbsAssignee: t.wbsAssignee,
    sktbAssignee: t.sktbAssignee,
  };
}




