import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import type { SbfTicket, TaskIdGroup } from '../types';
import {
  hasValidPlanDates,
  classifyBadge,
  applyTimelineFilter,
  buildTimelineHierarchy,
  computeTrackPeriod,
  buildTooltipModel,
  type TimelineFilter,
  type TaskIdRow,
} from '../timelineLayout';

// ============================================================
// 공용 테스트 fixture / generator
//
// taskIdAggregator.test.ts의 SbfTicket mock 생성 패턴을 참고하여
// SbfTicket / TaskIdGroup fixture를 구성한다.
// 이 파일은 이후 task(4.2/5.3/6.3)에서 확장되므로, 아래 헬퍼/생성기는
// 재사용 가능한 형태로 상단에 모아둔다.
// ============================================================

/** Revise 계열 milestone standardName 목록 (classifyBadge 판정 대상) */
const REVISE_NAMES = ['Flow Revise', 'SB Revise', 'Figma Revise'];

/** 일반(비-Revise) milestone standardName 목록 */
const NORMAL_MILESTONE_NAMES = [
  'Flow 초안',
  'Flow 상세',
  'Flow 상세보완',
  'SB v0.2',
  'SB v0.8',
  'SB v1.0',
  'Figma',
  '분석',
];

/** originalStatus 후보 ('제외' 포함 혼합) */
const ORIGINAL_STATUSES = ['진행중', '완료', '대기', '제외', '보류'];

/**
 * SbfTicket mock 생성 헬퍼.
 * taskIdAggregator.test.ts의 createSbfTicket 패턴을 따른다.
 */
function createSbfTicket(overrides: Partial<SbfTicket> = {}): SbfTicket {
  return {
    id: 'ROW-1',
    hasJiraKey: true,
    jiraKey: 'TEST-1',
    summary: '',
    taskType: '상세설계',
    detailSubType: '업무 Flow',
    originalStatus: '진행중',
    analysisStatus: '진행중',
    isCompleted: false,
    planStartDate: '2026-01-01',
    planEndDate: '2026-03-31',
    inspectionDate: null,
    wbsAssignee: '홍길동',
    sktbAssignee: '김철수',
    sbfModule: 'BSS',
    sbfTaskId: 'B1002',
    track: 'Track#1',
    taskDescription: '',
    wbsLevel7: '결제 처리',
    originalRowNumber: 1,
    milestone: {
      category: '업무Flow',
      standardName: 'Flow 초안',
      rawText: '',
      order: 500,
      matched: true,
    },
    sbfAnalysisStatus: '진행중',
    isValidCompletion: false,
    delayDays: null,
    dataWarnings: [],
    ...overrides,
  };
}

/**
 * TaskIdGroup mock 생성 헬퍼 (주어진 티켓 배열을 감싼다).
 * 집계 필드는 property/필터 테스트에 필요한 최소 수준으로만 채운다.
 */
function createTaskIdGroup(overrides: Partial<TaskIdGroup> = {}): TaskIdGroup {
  const tickets = overrides.tickets ?? [];
  return {
    taskId: 'B1002',
    taskName: '결제 처리',
    idType: 'SBF_DETAIL_ID',
    module: 'BSS',
    tracks: ['Track#1'],
    tickets,
    currentMilestone: null,
    lastCompletedMilestone: null,
    nextMilestone: null,
    totalCount: tickets.length,
    validCount: tickets.length,
    completedCount: 0,
    inProgressCount: 0,
    waitingCount: 0,
    futureCount: 0,
    excludedCount: 0,
    delayedCount: 0,
    dataIssueCount: 0,
    completionRate: 0,
    connectionStatus: 'unlinked',
    connectionCandidates: [],
    warnings: [],
    ...overrides,
  };
}

/**
 * SbfTicket 생성기.
 * - milestone.standardName: Revise 계열 / 일반 혼합
 * - originalStatus: '제외' 포함 혼합
 * - 담당자 / 업무 ID: 소수의 후보에서 선택 (필터 부분일치 커버)
 */
function sbfTicketArb(): fc.Arbitrary<SbfTicket> {
  return fc
    .record({
      standardName: fc.constantFrom(...REVISE_NAMES, ...NORMAL_MILESTONE_NAMES),
      originalStatus: fc.constantFrom(...ORIGINAL_STATUSES),
      wbsAssignee: fc.constantFrom('홍길동', '김영희', '이순신', ''),
      sktbAssignee: fc.constantFrom('김철수', '박보검', '최강창민', ''),
      sbfTaskId: fc.constantFrom('B1002', 'B3024', 'BA074', 'RM-BP-P001'),
    })
    .map(({ standardName, originalStatus, wbsAssignee, sktbAssignee, sbfTaskId }) =>
      createSbfTicket({
        originalStatus,
        wbsAssignee,
        sktbAssignee,
        sbfTaskId,
        milestone: {
          category: '업무Flow',
          standardName,
          rawText: '',
          order: 500,
          matched: true,
        },
      })
    );
}

/** TaskIdGroup 생성기 (0~5개의 티켓을 가진 그룹). */
function taskIdGroupArb(): fc.Arbitrary<TaskIdGroup> {
  return fc
    .array(sbfTicketArb(), { minLength: 0, maxLength: 5 })
    .map((tickets) => createTaskIdGroup({ tickets }));
}

/** TimelineFilter 생성기 (빈 문자열 포함 → 빈 필터 케이스도 생성). */
function timelineFilterArb(): fc.Arbitrary<TimelineFilter> {
  return fc.record({
    wbsAssignee: fc.constantFrom('', '홍', '김영희', '없는사람'),
    sktbAssignee: fc.constantFrom('', '김', '박보검', '없는사람'),
    sbfTaskId: fc.constantFrom('', 'B', 'B1002', 'ZZZ'),
  });
}

// ============================================================
// Property 9: 다중 Track 뱃지 분류는 규칙을 따른다
// ============================================================

describe('classifyBadge (Property 9)', () => {
  // Feature: milestone-timeline, Property 9: 다중 Track 뱃지 분류는 규칙을 따른다
  // Validates: Requirements 8.2
  it('Revise 계열이면 review, 아니고 제외면 move, 그 외 null', () => {
    fc.assert(
      fc.property(sbfTicketArb(), (ticket) => {
        const badge = classifyBadge(ticket);
        const isRevise = REVISE_NAMES.includes(ticket.milestone.standardName);

        if (isRevise) {
          expect(badge).toBe('review');
        } else if (ticket.originalStatus === '제외') {
          expect(badge).toBe('move');
        } else {
          expect(badge).toBeNull();
        }
      }),
      { numRuns: 200 }
    );
  });
});

// ============================================================
// Property 10: 필터 결과는 필터 조건을 만족한다
// ============================================================

describe('applyTimelineFilter (Property 10)', () => {
  // Feature: milestone-timeline, Property 10: 필터 결과는 필터 조건을 만족한다
  // Validates: Requirements 10.1
  it('결과 티켓은 필터 조건(부분일치)을 만족하고, 빈 필터는 항등이다', () => {
    fc.assert(
      fc.property(
        fc.array(taskIdGroupArb(), { minLength: 0, maxLength: 6 }),
        timelineFilterArb(),
        (groups, filter) => {
          const result = applyTimelineFilter(groups, filter);

          const wbs = filter.wbsAssignee.toLowerCase();
          const sktb = filter.sktbAssignee.toLowerCase();
          const taskId = filter.sbfTaskId.toLowerCase();
          const hasFilter = wbs !== '' || sktb !== '' || taskId !== '';

          // (a) 결과에 남은 모든 티켓은 비어있지 않은 필터 조건을 부분일치로 만족한다.
          for (const g of result) {
            for (const t of g.tickets) {
              if (wbs) expect(t.wbsAssignee.toLowerCase().includes(wbs)).toBe(true);
              if (sktb) expect(t.sktbAssignee.toLowerCase().includes(sktb)).toBe(true);
              if (taskId) expect(t.sbfTaskId.toLowerCase().includes(taskId)).toBe(true);
            }
          }

          // (b) 모든 필터 필드가 비면 결과 티켓 총수가 입력과 동일하다 (항등).
          if (!hasFilter) {
            const inputTicketCount = groups.reduce((sum, g) => sum + g.tickets.length, 0);
            const resultTicketCount = result.reduce((sum, g) => sum + g.tickets.length, 0);
            expect(resultTicketCount).toBe(inputTicketCount);
          }
        }
      ),
      { numRuns: 200 }
    );
  });
});

// ============================================================
// 단위 테스트: hasValidPlanDates 경계 케이스
// ============================================================

describe('hasValidPlanDates', () => {
  it('planStartDate가 null이면 false', () => {
    expect(hasValidPlanDates(createSbfTicket({ planStartDate: null }))).toBe(false);
  });

  it('planEndDate가 null이면 false', () => {
    expect(hasValidPlanDates(createSbfTicket({ planEndDate: null }))).toBe(false);
  });

  it('둘 다 null이면 false', () => {
    expect(
      hasValidPlanDates(createSbfTicket({ planStartDate: null, planEndDate: null }))
    ).toBe(false);
  });

  it('start > end이면 false', () => {
    expect(
      hasValidPlanDates(
        createSbfTicket({ planStartDate: '2026-03-31', planEndDate: '2026-01-01' })
      )
    ).toBe(false);
  });

  it('start == end이면 true (경계)', () => {
    expect(
      hasValidPlanDates(
        createSbfTicket({ planStartDate: '2026-02-15', planEndDate: '2026-02-15' })
      )
    ).toBe(true);
  });

  it('정상 start < end이면 true', () => {
    expect(
      hasValidPlanDates(
        createSbfTicket({ planStartDate: '2026-01-01', planEndDate: '2026-03-31' })
      )
    ).toBe(true);
  });
});

// ============================================================
// 계층/기간 속성 테스트용 확장 생성기 (Task 4.2)
//
// buildTimelineHierarchy / computeTrackPeriod 검증에는 아래 분포가 필요하다:
//   - 여러 track (다중 Track 중복 행 경로 커버)
//   - 여러 module (모듈 그룹핑/정렬 경로 커버)
//   - 유효/무효 날짜 혼합 (hasValidPlanDates 필터 경로 + 막대 유무 경로 커버)
//     · 유효: planStart <= planEnd
//     · 무효: null / 역전(start > end)
// 상단의 sbfTicketArb는 track/module/날짜를 고정하므로 재사용하지 않고
// 아래 hierarchyTicketArb / hierarchyGroupArb 로 별도 구성한다.
// ============================================================

/** track 후보 ('미지정' 포함) */
const TRACK_CANDIDATES = ['Track#1', 'Track#2', 'Track#3', '미지정', ''];

/** module 후보 (선두 숫자 있음/없음/미지정/빈값 혼합) */
const MODULE_CANDIDATES = ['1.판매', '2.주문', '10.정산', '고객관리', '미지정', ''];

/** 'YYYY-MM-DD' 유효 날짜 문자열 생성기 (유효한 월/일 범위 사용). */
function ymdArb(): fc.Arbitrary<string> {
  return fc
    .date({ min: new Date(2024, 0, 1), max: new Date(2027, 11, 31), noInvalidDate: true })
    .map((d) => {
      const yyyy = String(d.getFullYear()).padStart(4, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    });
}

/**
 * (planStartDate, planEndDate) 쌍 생성기.
 * 유효(start<=end) / 무효(역전 start>end) / null 결측 케이스를 섞는다.
 */
function planDatesArb(): fc.Arbitrary<{ start: string | null; end: string | null }> {
  const validPair = fc.tuple(ymdArb(), ymdArb()).map(([a, b]) => {
    // 사전순 정렬로 start <= end 보장 ('YYYY-MM-DD' 사전순 = 날짜순)
    const [start, end] = a <= b ? [a, b] : [b, a];
    return { start, end };
  });
  const reversedPair = fc.tuple(ymdArb(), ymdArb()).map(([a, b]) => {
    // 역전(start > end) 케이스. 동률이면 하루 어긋나게 재구성하지 않고 그대로(유효로 취급될 수 있음).
    const [start, end] = a >= b ? [a, b] : [b, a];
    return { start, end };
  });
  const nullStart = ymdArb().map((end) => ({ start: null, end }));
  const nullEnd = ymdArb().map((start) => ({ start, end: null }));
  const bothNull = fc.constant({ start: null, end: null });

  return fc.oneof(
    { weight: 5, arbitrary: validPair },
    { weight: 2, arbitrary: reversedPair },
    { weight: 1, arbitrary: nullStart },
    { weight: 1, arbitrary: nullEnd },
    { weight: 1, arbitrary: bothNull }
  );
}

/** 계층 테스트용 SbfTicket 생성기 (track/날짜를 다양하게 분포). */
function hierarchyTicketArb(): fc.Arbitrary<SbfTicket> {
  return fc
    .record({
      standardName: fc.constantFrom(...REVISE_NAMES, ...NORMAL_MILESTONE_NAMES),
      originalStatus: fc.constantFrom(...ORIGINAL_STATUSES),
      track: fc.constantFrom(...TRACK_CANDIDATES),
      dates: planDatesArb(),
    })
    .map(({ standardName, originalStatus, track, dates }) =>
      createSbfTicket({
        originalStatus,
        track,
        planStartDate: dates.start,
        planEndDate: dates.end,
        milestone: {
          category: '업무Flow',
          standardName,
          rawText: '',
          order: 500,
          matched: true,
        },
      })
    );
}

/** 계층 테스트용 TaskIdGroup 생성기 (module/taskId를 다양하게, 0~6개 티켓). */
function hierarchyGroupArb(): fc.Arbitrary<TaskIdGroup> {
  return fc
    .record({
      taskId: fc.constantFrom('B1002', 'B3024', 'BA074', 'A0011', 'C9999'),
      module: fc.constantFrom(...MODULE_CANDIDATES),
      tickets: fc.array(hierarchyTicketArb(), { minLength: 0, maxLength: 6 }),
    })
    .map(({ taskId, module, tickets }) => createTaskIdGroup({ taskId, module, tickets }));
}

/** 계층 테스트용 TaskIdGroup 배열 생성기. */
function hierarchyGroupsArb(): fc.Arbitrary<TaskIdGroup[]> {
  return fc.array(hierarchyGroupArb(), { minLength: 0, maxLength: 6 });
}

// ============================================================
// Property 1: 계층 변환은 유효 막대 행을 보존하고 올바른 Track에 배정한다
// ============================================================

describe('buildTimelineHierarchy (Property 1)', () => {
  // Feature: milestone-timeline, Property 1: 계층 변환은 유효 막대 행을 보존하고 올바른 Track에 배정한다
  // Validates: Requirements 3.1, 8.1
  it('각 행이 정확히 하나의 (Track,모듈) 그룹에 속하고, 막대 track이 행 track과 일치하며, 모듈 내 업무 ID 오름차순', () => {
    fc.assert(
      fc.property(hierarchyGroupsArb(), (groups) => {
        const tree = buildTimelineHierarchy(groups, { groupByModule: true });

        // (a) 모든 리프 TaskIdRow는 정확히 하나의 (Track, 모듈) 그룹에 속한다.
        //     → 트리 순회로 각 행 인스턴스가 단 한 번만 등장하는지 확인.
        const seen = new Set<TaskIdRow>();
        for (const track of tree.tracks) {
          for (const mg of track.modules) {
            for (const row of mg.rows) {
              // 이 행은 소속 Track 그룹의 track 값과 일치해야 한다.
              expect(row.track).toBe(track.track);
              // 이 행은 소속 모듈 그룹의 module 값과 일치해야 한다.
              expect(row.module).toBe(mg.module);
              // 중복 배정 금지 (정확히 하나의 그룹).
              expect(seen.has(row)).toBe(false);
              seen.add(row);

              // (b) 행의 모든 막대 티켓의 track은 행의 track과 일치한다.
              //     (빈 track은 '미지정'으로 정규화되므로 정규화 후 비교)
              for (const bar of row.bars) {
                const normalized = bar.ticket.track || '미지정';
                expect(normalized).toBe(row.track);
              }
            }

            // (c) 모듈 내 행은 업무 ID(taskId) 오름차순 정렬(localeCompare 'ko').
            const ids = mg.rows.map((r) => r.taskId);
            const sortedIds = [...ids].sort((a, b) => a.localeCompare(b, 'ko'));
            expect(ids).toEqual(sortedIds);
          }
        }
      }),
      { numRuns: 200 }
    );
  });
});

// ============================================================
// Property 2: 모듈 그룹 토글은 표시 행 수를 보존한다
// ============================================================

describe('buildTimelineHierarchy (Property 2)', () => {
  // Feature: milestone-timeline, Property 2: 모듈 그룹 토글은 표시 행 수를 보존한다
  // Validates: Requirements 3.4
  it('groupByModule true/false 트리의 리프 TaskIdRow 총 개수가 동일하다', () => {
    fc.assert(
      fc.property(hierarchyGroupsArb(), (groups) => {
        const grouped = buildTimelineHierarchy(groups, { groupByModule: true });
        const flat = buildTimelineHierarchy(groups, { groupByModule: false });

        const countLeaves = (tree: ReturnType<typeof buildTimelineHierarchy>): number =>
          tree.tracks.reduce(
            (sum, tr) => sum + tr.modules.reduce((s, m) => s + m.rows.length, 0),
            0
          );

        expect(countLeaves(flat)).toBe(countLeaves(grouped));
      }),
      { numRuns: 200 }
    );
  });
});

// ============================================================
// 예제 기반: Module_Sort_Order 정렬 (R10.4 / R4.4, R4.5)
//
// 모듈명에 선두 숫자 접두어가 없을 때 한국어 로케일 문자열 정렬이 적용되고,
// '미지정' 그룹이 항상 맨 뒤에 배치되는지 예제로 검증한다.
// (실제 모듈명 '[T기획]CVM' 등에는 선두 숫자가 없어 문자열 정렬 경로로 동작한다.)
// ============================================================

describe('buildTimelineHierarchy - Module_Sort_Order (예제)', () => {
  it('선두 숫자 없는 모듈명은 한국어 문자열 오름차순, 미지정은 맨 뒤', () => {
    // 동일 Track에 서로 다른 모듈 3종을 배치한다. 유효 계획일정을 가진 티켓으로 구성.
    const groups: TaskIdGroup[] = [
      createTaskIdGroup({
        taskId: 'B0002',
        module: '[T기획]상담',
        tickets: [createSbfTicket({ track: 'Track#1', sbfTaskId: 'B0002' })],
      }),
      createTaskIdGroup({
        taskId: 'B0003',
        module: '미지정',
        tickets: [createSbfTicket({ track: 'Track#1', sbfTaskId: 'B0003' })],
      }),
      createTaskIdGroup({
        taskId: 'B0001',
        module: '[T기획]CVM',
        tickets: [createSbfTicket({ track: 'Track#1', sbfTaskId: 'B0001' })],
      }),
    ];

    const tree = buildTimelineHierarchy(groups, { groupByModule: true });

    // 단일 Track('Track#1')만 존재한다.
    expect(tree.tracks).toHaveLength(1);
    const moduleOrder = tree.tracks[0].modules.map((m) => m.module);

    // 선두 숫자가 없으므로 문자열 정렬(localeCompare 'ko') 경로 → '미지정'은 항상 맨 뒤.
    const expected = ['[T기획]CVM', '[T기획]상담'].sort((a, b) => a.localeCompare(b, 'ko'));
    expect(moduleOrder).toEqual([...expected, '미지정']);
    // '미지정' 그룹이 정렬 결과의 맨 뒤에 위치한다.
    expect(moduleOrder[moduleOrder.length - 1]).toBe('미지정');
  });
});

// ============================================================
// Property 3: Track 기간은 유효 날짜의 최소/최대와 일치한다
// ============================================================

describe('computeTrackPeriod (Property 3)', () => {
  // Feature: milestone-timeline, Property 3: Track 기간은 유효 날짜의 최소/최대와 일치한다
  // Validates: Requirements 3.2
  it('non-null이면 start=모든 유효 막대 시작 최소, end=최대. 유효 막대 없으면 null', () => {
    fc.assert(
      fc.property(hierarchyGroupsArb(), (groups) => {
        // 계층을 만들어 실제 rows(막대 포함)를 얻는다. (bars는 hasValidPlanDates 통과분만 포함)
        const tree = buildTimelineHierarchy(groups, { groupByModule: true });

        for (const track of tree.tracks) {
          const rows = track.rows;
          const period = computeTrackPeriod(rows);

          // rows의 모든 막대 start/end 수집 ('YYYY-MM-DD' 사전순 = 날짜순)
          const starts: string[] = [];
          const ends: string[] = [];
          for (const row of rows) {
            for (const bar of row.bars) {
              starts.push(bar.start);
              ends.push(bar.end);
            }
          }

          if (starts.length === 0) {
            // 유효 막대 없음 → null
            expect(period).toBeNull();
          } else {
            expect(period).not.toBeNull();
            const expectedStart = starts.reduce((min, s) => (s < min ? s : min));
            const expectedEnd = ends.reduce((max, e) => (e > max ? e : max));
            expect(period!.start).toBe(expectedStart);
            expect(period!.end).toBe(expectedEnd);
          }
        }
      }),
      { numRuns: 200 }
    );
  });
});

// ============================================================
// 스케일/좌표/눈금/오늘선 속성 테스트용 생성기 (Task 5.3)
//
// 대상: computeTimeScale, dateToX, durationToWidth, generateTicks,
//       computeTodayMarker (Property 4~7).
// 상단의 ymdArb('YYYY-MM-DD' 유효 날짜 생성기)를 재사용한다.
// parseLocalDate는 로컬 자정 파싱을 전제로 한다.
// ============================================================

import {
  computeTimeScale,
  dateToX,
  durationToWidth,
  generateTicks,
  computeTodayMarker,
  parseLocalDate,
  startOfDay,
  startOfWeek,
  startOfMonth,
  addDays,
  durationInDays,
  PX_PER_DAY_WEEK,
  PX_PER_DAY_MONTH,
  type TimeScale,
  type TimeUnit,
} from '../timelineLayout';

/** TimeUnit 생성기 ('week' | 'month'). */
function timeUnitArb(): fc.Arbitrary<TimeUnit> {
  return fc.constantFrom<TimeUnit>('week', 'month');
}

/**
 * computeTimeScale로 만든 TimeScale 생성기.
 * 실제 트리(hierarchyGroupsArb)로부터 computeTimeScale를 거쳐 스케일을 산출한다.
 * 유효 막대가 하나도 없으면 빈 스케일(rangeStart===rangeEnd, pxPerDay=1)이 나올 수 있으며,
 * 이 경우도 dateToX 단조성/기준점 불변식은 성립해야 하므로 그대로 사용한다.
 */
function computedTimeScaleArb(): fc.Arbitrary<TimeScale> {
  return fc
    .record({ groups: hierarchyGroupsArb(), unit: timeUnitArb() })
    .map(({ groups, unit }) => {
      const tree = buildTimelineHierarchy(groups, { groupByModule: true });
      return computeTimeScale(tree, unit);
    });
}

/**
 * TimeScale 생성기.
 * 랜덤 rangeStart(로컬 자정) + 양수 pxPerDay(주=12/월=4) + 랜덤 기간으로 구성한다.
 * design.md의 computeTimeScale 산식과 동일하게 rangeStart/rangeEnd/pxPerDay/totalWidth를
 * 채워 유효한 스케일을 만든다. (ticks는 좌표 계산과 무관하므로 여기서는 generateTicks로 채운다.)
 */
function timeScaleArb(): fc.Arbitrary<TimeScale> {
  return fc
    .record({
      startYmd: ymdArb(),
      spanDays: fc.integer({ min: 0, max: 400 }),
      unit: timeUnitArb(),
    })
    .map(({ startYmd, spanDays, unit }) => {
      const rangeStart = startOfDay(parseLocalDate(startYmd));
      const rangeEnd = addDays(rangeStart, spanDays);
      const pxPerDay = unit === 'week' ? PX_PER_DAY_WEEK : PX_PER_DAY_MONTH;
      const ticks = generateTicks(rangeStart, rangeEnd, unit, pxPerDay);
      const totalWidth = durationInDays(rangeStart, rangeEnd) * pxPerDay;
      return { rangeStart, rangeEnd, pxPerDay, ticks, totalWidth };
    });
}

// ============================================================
// Property 4: 날짜→x 매핑은 단조 증가하고 기준점이 0이다
// ============================================================

describe('dateToX (Property 4)', () => {
  // Feature: milestone-timeline, Property 4: 날짜→x 매핑은 단조 증가하고 기준점이 0이다
  // Validates: Requirements 6.1
  it('d1<=d2 ⇒ dateToX(d1)<=dateToX(d2), dateToX(rangeStart)===0', () => {
    // 직접 구성한 스케일 + computeTimeScale로 산출한 실제 스케일을 모두 검증한다.
    const scaleArb = fc.oneof(timeScaleArb(), computedTimeScaleArb());
    fc.assert(
      fc.property(scaleArb, ymdArb(), ymdArb(), (scale, ymd1, ymd2) => {
        // 두 날짜를 로컬 자정으로 파싱한 뒤 오름차순(d1 <= d2)으로 정렬한다.
        const a = startOfDay(parseLocalDate(ymd1));
        const b = startOfDay(parseLocalDate(ymd2));
        const [d1, d2] = a <= b ? [a, b] : [b, a];

        // (a) 단조 증가: d1 <= d2 ⇒ dateToX(d1) <= dateToX(d2)
        expect(dateToX(d1, scale)).toBeLessThanOrEqual(dateToX(d2, scale));

        // (b) 기준점: dateToX(rangeStart) === 0
        expect(dateToX(scale.rangeStart, scale)).toBe(0);
      }),
      { numRuns: 200 }
    );
  });
});

// ============================================================
// Property 5: 기간→폭은 양수이고 종료일 포함이다
// ============================================================

describe('durationToWidth (Property 5)', () => {
  // Feature: milestone-timeline, Property 5: 기간→폭은 양수이고 종료일 포함이다
  // Validates: Requirements 6.1
  it('폭은 pxPerDay 이상(최소 1일)이고, end가 커질수록 단조 증가한다', () => {
    fc.assert(
      fc.property(
        timeScaleArb(),
        ymdArb(),
        ymdArb(),
        fc.integer({ min: 1, max: 60 }),
        (scale, ymdA, ymdB, extraDays) => {
          // start <= end 인 날짜 쌍을 구성한다.
          const a = startOfDay(parseLocalDate(ymdA));
          const b = startOfDay(parseLocalDate(ymdB));
          const [start, end] = a <= b ? [a, b] : [b, a];

          const width = durationToWidth(start, end, scale);

          // (a) 종료일 포함(inclusive) → 최소 1일 폭 보장: width >= pxPerDay
          expect(width).toBeGreaterThanOrEqual(scale.pxPerDay);

          // (b) end가 커지면 폭은 단조 증가한다 (start 고정, end를 뒤로 이동).
          const laterEnd = addDays(end, extraDays);
          const laterWidth = durationToWidth(start, laterEnd, scale);
          expect(laterWidth).toBeGreaterThanOrEqual(width);
        }
      ),
      { numRuns: 200 }
    );
  });
});

// ============================================================
// Property 6: 눈금은 오름차순이며 범위를 벗어나지 않는다
// ============================================================

describe('generateTicks (Property 6)', () => {
  // Feature: milestone-timeline, Property 6: 눈금은 오름차순이며 범위를 벗어나지 않는다
  // Validates: Requirements 5.1, 5.2
  it('눈금 date/x가 순증가하고, 각 눈금이 단위 경계(주=월요일/월=1일)에 정렬된다', () => {
    fc.assert(
      fc.property(
        ymdArb(),
        fc.integer({ min: 0, max: 400 }),
        timeUnitArb(),
        (startYmd, spanDays, unit) => {
          const rangeStart = startOfDay(parseLocalDate(startYmd));
          const rangeEnd = addDays(rangeStart, spanDays);
          const pxPerDay = unit === 'week' ? PX_PER_DAY_WEEK : PX_PER_DAY_MONTH;

          const ticks = generateTicks(rangeStart, rangeEnd, unit, pxPerDay);

          for (let i = 0; i < ticks.length; i++) {
            const tick = ticks[i];

            // (c) 각 눈금은 단위 경계에 정렬된다.
            if (unit === 'week') {
              // 주: 월요일 시작(startOfWeek와 동일)
              expect(tick.date.getTime()).toBe(startOfWeek(tick.date).getTime());
            } else {
              // 월: 1일
              expect(tick.date.getDate()).toBe(1);
              expect(tick.date.getTime()).toBe(startOfMonth(tick.date).getTime());
            }

            // x는 rangeStart 기준 일수 * pxPerDay 와 일치해야 한다.
            expect(tick.x).toBe(durationInDays(rangeStart, tick.date) * pxPerDay);

            if (i > 0) {
              const prev = ticks[i - 1];
              // (a) date 순증가
              expect(tick.date.getTime()).toBeGreaterThan(prev.date.getTime());
              // (b) x 순증가
              expect(tick.x).toBeGreaterThan(prev.x);
            }
          }
        }
      ),
      { numRuns: 200 }
    );
  });
});

// ============================================================
// Property 7: 오늘 날짜선은 범위 안에서만 표시된다
// ============================================================

describe('computeTodayMarker (Property 7)', () => {
  // Feature: milestone-timeline, Property 7: 오늘 날짜선은 범위 안에서만 표시된다
  // Validates: Requirements 5.4
  it('today가 [rangeStart, rangeEnd] 내면 dateToX(today)와 동일, 밖이면 null', () => {
    fc.assert(
      fc.property(timeScaleArb(), ymdArb(), (scale, todayYmd) => {
        const today = parseLocalDate(todayYmd);
        const d = startOfDay(today);

        const marker = computeTodayMarker(today, scale);

        if (d < scale.rangeStart || d > scale.rangeEnd) {
          // 범위 밖 → null
          expect(marker).toBeNull();
        } else {
          // 범위 내 → dateToX(today)와 동일값
          expect(marker).toBe(dateToX(d, scale));
        }
      }),
      { numRuns: 200 }
    );
  });
});

// ============================================================
// buildTooltipModel (Property 11) + 예시 단위 테스트
// ============================================================

describe('buildTooltipModel', () => {
  it('필수 8개 필드를 SbfTicket에서 매핑한다', () => {
    const ticket = createSbfTicket({
      jiraKey: 'BSS-123',
      originalStatus: '진행중',
      sbfAnalysisStatus: '진행중',
      planStartDate: '2026-01-01',
      planEndDate: '2026-03-31',
      wbsAssignee: '홍길동',
      sktbAssignee: '김철수',
      milestone: {
        category: '업무Flow',
        standardName: 'Flow 초안',
        rawText: '',
        order: 500,
        matched: true,
      },
    });

    const model = buildTooltipModel(ticket);

    expect(model).toEqual({
      milestoneName: 'Flow 초안',
      jiraKey: 'BSS-123',
      originalStatus: '진행중',
      analysisStatus: '진행중',
      planStart: '2026-01-01',
      planEnd: '2026-03-31',
      wbsAssignee: '홍길동',
      sktbAssignee: '김철수',
    });
  });

  it('jiraKey가 빈 문자열이면 id로 폴백한다', () => {
    const ticket = createSbfTicket({ jiraKey: '', id: 'ROW-42' });
    expect(buildTooltipModel(ticket).jiraKey).toBe('ROW-42');
  });

  it('planStartDate/planEndDate가 null이면 "-"로 표시한다', () => {
    const ticket = createSbfTicket({ planStartDate: null, planEndDate: null });
    const model = buildTooltipModel(ticket);
    expect(model.planStart).toBe('-');
    expect(model.planEnd).toBe('-');
  });

  it('원본 날짜 문자열을 변환 없이 그대로 사용한다', () => {
    const ticket = createSbfTicket({ planStartDate: '2026-12-31', planEndDate: '2027-01-01' });
    const model = buildTooltipModel(ticket);
    expect(model.planStart).toBe('2026-12-31');
    expect(model.planEnd).toBe('2027-01-01');
  });
});

// Feature: milestone-timeline, Property 11: 툴팁 모델은 필수 필드를 포함하고 지연을 제외한다
// Validates: Requirements 9.1
describe('buildTooltipModel (Property 11)', () => {
  it('필수 8개 필드를 모두 포함하고, delayDays(지연) 정보는 포함하지 않는다', () => {
    fc.assert(
      fc.property(
        fc.record({
          standardName: fc.constantFrom(...REVISE_NAMES, ...NORMAL_MILESTONE_NAMES),
          originalStatus: fc.constantFrom(...ORIGINAL_STATUSES),
          jiraKey: fc.constantFrom('', 'BSS-1', 'BSS-999'),
          id: fc.constantFrom('ROW-1', 'ROW-2'),
          wbsAssignee: fc.constantFrom('홍길동', '김영희', '미지정'),
          sktbAssignee: fc.constantFrom('김철수', '박보검', '미지정'),
          planStartDate: fc.constantFrom(null, '2026-01-01', '2026-05-10'),
          planEndDate: fc.constantFrom(null, '2026-03-31', '2026-06-30'),
          delayDays: fc.constantFrom(null, 0, 5, 30),
        }),
        (fields) => {
          const ticket = createSbfTicket({
            id: fields.id,
            jiraKey: fields.jiraKey,
            originalStatus: fields.originalStatus,
            sbfAnalysisStatus: '진행중',
            planStartDate: fields.planStartDate,
            planEndDate: fields.planEndDate,
            wbsAssignee: fields.wbsAssignee,
            sktbAssignee: fields.sktbAssignee,
            delayDays: fields.delayDays,
            milestone: {
              category: '업무Flow',
              standardName: fields.standardName,
              rawText: '',
              order: 500,
              matched: true,
            },
          });

          const model = buildTooltipModel(ticket);

          // 필수 8개 필드가 모두 존재한다.
          const keys = Object.keys(model).sort();
          expect(keys).toEqual(
            [
              'analysisStatus',
              'jiraKey',
              'milestoneName',
              'originalStatus',
              'planEnd',
              'planStart',
              'sktbAssignee',
              'wbsAssignee',
            ].sort()
          );

          // 각 필드가 올바른 원본 값과 일치한다 (날짜는 원본 문자열 그대로, null이면 '-').
          expect(model.milestoneName).toBe(fields.standardName);
          expect(model.jiraKey).toBe(fields.jiraKey || fields.id);
          expect(model.originalStatus).toBe(fields.originalStatus);
          expect(model.analysisStatus).toBe('진행중');
          expect(model.planStart).toBe(fields.planStartDate ?? '-');
          expect(model.planEnd).toBe(fields.planEndDate ?? '-');
          expect(model.wbsAssignee).toBe(fields.wbsAssignee);
          expect(model.sktbAssignee).toBe(fields.sktbAssignee);

          // 지연(delayDays) 정보는 포함하지 않는다.
          expect(keys).not.toContain('delayDays');
          expect(Object.values(model)).not.toContain(fields.delayDays);
        }
      ),
      { numRuns: 300 }
    );
  });
});

// ============================================================
// 레인 배치 속성 테스트용 생성기 (Task 6.3)
//
// 대상: packLanes (Property 8).
// TimelineBar 생성기: 좁은 날짜 범위(2026-01-01 ~ 2026-02-28)에서
// start<=end 인 유효 구간을 만들어 겹침/비겹침/경계접촉이 다양하게
// 섞이도록 한다. ticket 등 나머지 필드는 createSbfTicket로 최소 구성하고
// columnId/isRevise/badge는 고정/임의로 둔다(레인 배치에 무관).
// ============================================================

import { packLanes, type TimelineBar } from '../timelineLayout';

/** 좁은 범위(2026-01-01 ~ 2026-02-28)의 'YYYY-MM-DD' 유효 날짜 생성기. */
function narrowYmdArb(): fc.Arbitrary<string> {
  return fc
    .date({
      min: new Date(2026, 0, 1),
      max: new Date(2026, 1, 28),
      noInvalidDate: true,
    })
    .map((d) => {
      const yyyy = String(d.getFullYear()).padStart(4, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    });
}

/**
 * TimelineBar 생성기.
 * 좁은 날짜 범위에서 start<=end 유효 구간을 만든다 ('YYYY-MM-DD' 사전순 = 날짜순).
 * 좁은 범위이므로 겹침/비겹침/경계접촉 케이스가 자연스럽게 섞인다.
 */
function timelineBarArb(): fc.Arbitrary<TimelineBar> {
  return fc
    .tuple(narrowYmdArb(), narrowYmdArb(), fc.boolean())
    .map(([a, b, isRevise]) => {
      const [start, end] = a <= b ? [a, b] : [b, a];
      return {
        ticket: createSbfTicket({ planStartDate: start, planEndDate: end }),
        columnId: 'flow_draft',
        isRevise,
        start,
        end,
        badge: null,
      };
    });
}

/**
 * 최대 동시 겹침 수 계산 (경계 포함).
 * 각 막대의 start 시점을 기준점으로 삼아, 해당 시점을 포함하는 막대 수
 * (b.start <= point <= b.end)의 최대값을 구한다.
 * 인터벌 그래프에서 최대 clique는 반드시 어떤 구간의 시작점에서 발생하므로,
 * 모든 start 시점만 검사해도 전역 최대 동시 겹침 수와 일치한다.
 * ('YYYY-MM-DD' 사전순 비교 = 날짜순 비교)
 */
function maxConcurrentOverlap(bars: TimelineBar[]): number {
  let max = 0;
  for (const point of bars.map((b) => b.start)) {
    let count = 0;
    for (const b of bars) {
      if (b.start <= point && point <= b.end) count++;
    }
    if (count > max) max = count;
  }
  return max;
}

// ============================================================
// Property 8: 같은 레인의 막대는 겹치지 않는다
// ============================================================

describe('packLanes (Property 8)', () => {
  // Feature: milestone-timeline, Property 8: 같은 레인의 막대는 겹치지 않는다
  // Validates: Requirements 7.1
  it('동일 laneIndex 두 막대는 구간이 겹치지 않고, laneCount >= 최대 동시 겹침 수', () => {
    fc.assert(
      fc.property(
        fc.array(timelineBarArb(), { minLength: 0, maxLength: 12 }),
        (bars) => {
          const { placed, laneCount } = packLanes(bars);

          // laneCount는 사용된 레인 인덱스 개수와 일치해야 한다.
          const usedLanes = new Set(placed.map((p) => p.laneIndex));
          for (const idx of usedLanes) {
            expect(idx).toBeGreaterThanOrEqual(0);
            expect(idx).toBeLessThan(laneCount);
          }
          expect(placed.length).toBe(bars.length);

          // (a) 동일 laneIndex를 가진 임의의 두 막대는 겹치지 않는다.
          //     packLanes는 경계 접촉(s == 이전 e)도 분리하므로, 같은 레인의
          //     막대들은 시작일 정렬 시 서로 s > 직전 e(엄격) 관계여야 한다.
          //     겹침 판정(경계 포함): s1<=e2 && s2<=e1.
          const byLane = new Map<number, TimelineBar[]>();
          for (const p of placed) {
            if (!byLane.has(p.laneIndex)) byLane.set(p.laneIndex, []);
            byLane.get(p.laneIndex)!.push(p.bar);
          }

          for (const laneBars of byLane.values()) {
            for (let i = 0; i < laneBars.length; i++) {
              for (let j = i + 1; j < laneBars.length; j++) {
                const [b1, b2] = [laneBars[i], laneBars[j]];
                // 경계 포함 겹침이 없어야 한다: NOT (s1<=e2 && s2<=e1)
                const overlaps = b1.start <= b2.end && b2.start <= b1.end;
                expect(overlaps).toBe(false);
              }
            }
          }

          // (b) laneCount >= 최대 동시 겹침 수 (경계 포함).
          expect(laneCount).toBeGreaterThanOrEqual(maxConcurrentOverlap(bars));
        }
      ),
      { numRuns: 200 }
    );
  });
});
