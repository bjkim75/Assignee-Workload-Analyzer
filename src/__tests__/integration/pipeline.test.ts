import { describe, it, expect } from 'vitest';
import { validateSchema } from '../../core/validator';
import { normalizeRow } from '../../core/normalizer';
import { classifyTaskType } from '../../core/classifier';
import { determineStatus } from '../../core/statusDeterminer';
import { allocateTicket } from '../../core/monthlyAllocator';
import { computeKPI, applyFilters } from '../../core/aggregator';
import type { ParseExcelResult } from '../../core/parser';
import type {
  ParsedTicket,
  MonthlyAllocation,
  CompletionRecord,
  DataQualityWarning,
  AnalysisResult,
  AnalysisMetadata,
  FilterState,
} from '../../core/types';
import { REQUIRED_COLUMNS, REQUIRED_SHEET_NAME } from '../../utils/constants';

// ===== 테스트 헬퍼 =====

/** 필수 컬럼 전체를 포함하는 헤더 배열 */
function makeHeaders(): string[] {
  return [...REQUIRED_COLUMNS];
}

/** 표준 데이터 행 생성 */
function makeRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    '키': 'TEST-1',
    '요약': '[1.1.1] 상위기획 테스트',
    '[N]진척집계대상': 'Y',
    '상태': '진행중',
    '[N]계획시작일': '2026-01-20',
    '[N]계획종료일': '2026-03-10',
    '[N]SKT/B점검일': undefined,
    '[N]WBS 담당자': '홍길동',
    '[N]SKT/B 담당자': '김철수',
    '[N]모듈명': 'BSS',
    '[N]SBF_업무ID/명': 'SBF-001',
    '[N]WBS Level6': 'Track A',
    '[N]WBS Level7': 'Level7-1',
    ...overrides,
  };
}

/** ParseExcelResult 생성 */
function makeParsedResult(rows: Record<string, unknown>[]): ParseExcelResult {
  return {
    sheetNames: [REQUIRED_SHEET_NAME],
    targetSheet: {
      headers: makeHeaders(),
      rows,
    },
  };
}

/**
 * 전체 분석 파이프라인을 실행한다.
 * (useAnalysis.ts의 runPipeline 로직과 동일)
 */
function runFullPipeline(rows: Record<string, unknown>[], fileName = 'test.xlsx'): AnalysisResult {
  const parsed = makeParsedResult(rows);

  // 1. 검증
  const validation = validateSchema(parsed);
  if (!validation.valid) {
    throw new Error(validation.error.message);
  }

  const totalRows = validation.rows.length;

  // 2. 정규화 + 필터링
  const normalizedRows = validation.rows.map((row) => normalizeRow(row));
  const targetRows = normalizedRows.filter((row) => row.isTarget);
  const targetRowCount = targetRows.length;

  // 3. 분류 + 상태 판정 + Ticket 생성
  const tickets: ParsedTicket[] = [];
  const allWarnings: DataQualityWarning[] = [];
  let excludedRows = 0;

  for (let i = 0; i < targetRows.length; i++) {
    const normalized = targetRows[i];
    const rowNumber = i + 1;

    const classification = classifyTaskType(normalized.summary);

    if (classification.excluded) {
      excludedRows++;
      allWarnings.push({
        ticketId: `ROW-${rowNumber}`,
        rowNumber,
        type: 'unclassified_row',
        message: classification.excludeReason ?? '분류 불가',
      });
      continue;
    }

    const status = determineStatus(normalized.originalStatus, normalized.inspectionDate);

    const jiraKeyMatch = normalized.summary.match(/\b[A-Z]+-\d+\b/);
    const hasJiraKey = jiraKeyMatch !== null;
    const id = hasJiraKey ? jiraKeyMatch[0] : `ROW-${rowNumber}`;

    const ticket: ParsedTicket = {
      id,
      hasJiraKey,
      jiraKey: normalized.jiraKey,
      summary: normalized.summary,
      taskType: classification.taskType,
      detailSubType: classification.detailSubType,
      originalStatus: normalized.originalStatus,
      analysisStatus: status.analysisStatus,
      isCompleted: status.isCompleted,
      planStartDate: normalized.planStartDate,
      planEndDate: normalized.planEndDate,
      inspectionDate: normalized.inspectionDate,
      wbsAssignee: normalized.wbsAssignee,
      sktbAssignee: normalized.sktbAssignee,
      sbfModule: normalized.sbfModule,
      sbfTaskId: normalized.sbfTaskId,
      track: classification.taskType === '상위기획' ? '미지정' : normalized.track,
      taskDescription: classification.taskType === '상위기획' ? normalized.track : '',
      wbsLevel7: normalized.wbsLevel7,
      originalRowNumber: rowNumber,
    };

    tickets.push(ticket);
  }

  // 4. 월별 배분
  const allAllocations: MonthlyAllocation[] = [];
  const allCompletions: CompletionRecord[] = [];

  for (const ticket of tickets) {
    const result = allocateTicket(ticket);
    allAllocations.push(...result.allocations);
    allCompletions.push(...result.completionRecords);
    allWarnings.push(...result.warnings);
  }

  // 5. 월 범위
  const allMonths = new Set<string>();
  for (const a of allAllocations) allMonths.add(a.month);
  for (const c of allCompletions) allMonths.add(c.completionMonth);
  const sortedMonths = Array.from(allMonths).sort();

  const metadata: AnalysisMetadata = {
    totalRows,
    targetRows: targetRowCount,
    analyzedTickets: tickets.length,
    excludedRows,
    monthRange: { start: sortedMonths[0] ?? '', end: sortedMonths[sortedMonths.length - 1] ?? '' },
    fileName,
  };

  return {
    tickets,
    monthlyAllocations: allAllocations,
    completionRecords: allCompletions,
    warnings: allWarnings,
    metadata,
  };
}

/** 빈 FilterState */
function emptyFilter(): FilterState {
  return {
    year: null,
    months: [],
    taskTypes: [],
    detailSubTypes: [],
    originalStatuses: [],
    analysisStatuses: [],
    wbsAssignees: [],
    sktbAssignees: [],
    sbfModules: [],
    sbfTaskIds: [],
    tracks: [],
    wbsLevel7s: [],
  };
}

// ===== 파이프라인 통합 테스트 =====

describe('통합 테스트: 전체 분석 파이프라인', () => {
  describe('정상 흐름: 파싱 → 검증 → 정규화 → 분류 → 상태 판정 → 월별 배분', () => {
    it('유효한 데이터로 전체 파이프라인을 정상 실행한다', () => {
      const rows = [
        makeRow(),
        makeRow({ '요약': '[1.1.3.1] 업무 Flow 작업', '[N]WBS 담당자': '이영희', '[N]SKT/B 담당자': '박민수' }),
        makeRow({ '요약': '[1.1.3.11] SB 작업', '[N]WBS 담당자': '최수진' }),
      ];

      const result = runFullPipeline(rows);

      expect(result.tickets).toHaveLength(3);
      expect(result.metadata.totalRows).toBe(3);
      expect(result.metadata.targetRows).toBe(3);
      expect(result.metadata.analyzedTickets).toBe(3);
      expect(result.metadata.excludedRows).toBe(0);
    });

    it('[N]모듈명 값이 파이프라인 끝까지 sbfModule로 전파된다', () => {
      const rows = [
        makeRow({ '[N]모듈명': '[T기획]CVM' }),
        makeRow({ '요약': '[1.1.3.1] 업무 Flow 작업', '[N]모듈명': '[T기획]상담' }),
        makeRow({ '요약': '[1.1.3.11] SB 작업', '[N]모듈명': '  [T기획]데이터  ' }), // trim 확인
      ];

      const result = runFullPipeline(rows);

      expect(result.tickets).toHaveLength(3);
      expect(result.tickets[0].sbfModule).toBe('[T기획]CVM');
      expect(result.tickets[1].sbfModule).toBe('[T기획]상담');
      // 앞뒤 공백은 정규화 단계에서 제거된다
      expect(result.tickets[2].sbfModule).toBe('[T기획]데이터');
    });

    it('[N]모듈명 값이 비어 있으면 sbfModule이 빈 문자열로 저장된다', () => {
      const rows = [
        makeRow({ '[N]모듈명': '' }),
        makeRow({ '요약': '[1.1.3.1] 업무 Flow 작업', '[N]모듈명': '   ' }),
      ];

      const result = runFullPipeline(rows);

      // 빈/공백 값은 파서에서 ''로 저장되고 그룹핑 지점에서 '미지정'으로 정규화된다
      expect(result.tickets[0].sbfModule).toBe('');
      expect(result.tickets[1].sbfModule).toBe('');
    });

    it('진척집계대상 Y인 행만 분석 대상에 포함한다', () => {
      const rows = [
        makeRow({ '[N]진척집계대상': 'Y' }),
        makeRow({ '[N]진척집계대상': 'N' }),
        makeRow({ '[N]진척집계대상': ' y ' }), // trim + case-insensitive
        makeRow({ '[N]진척집계대상': '' }),
        makeRow({ '[N]진척집계대상': 'yes' }),
      ];

      const result = runFullPipeline(rows);

      // Y와 ' y ' (2건)만 대상
      expect(result.metadata.targetRows).toBe(2);
      expect(result.tickets).toHaveLength(2);
    });

    it('업무 유형을 정확히 분류한다', () => {
      const rows = [
        makeRow({ '요약': '[1.1.1] 상위기획' }),
        makeRow({ '요약': '[1.1.3.1] 업무 Flow' }),
        makeRow({ '요약': '[1.1.3.11] SB 작업' }),
        makeRow({ '요약': '[1.1.3.2] 기타 상세설계' }),
        makeRow({ '요약': '[2.0.0] 기타 업무' }), // excluded
      ];

      const result = runFullPipeline(rows);

      expect(result.tickets).toHaveLength(4);
      expect(result.metadata.excludedRows).toBe(1);

      const upperPlan = result.tickets.filter(t => t.taskType === '상위기획');
      const workflow = result.tickets.filter(t => t.detailSubType === '업무 Flow');
      const sbWork = result.tickets.filter(t => t.detailSubType === 'SB 작업');
      const otherDetail = result.tickets.filter(t => t.detailSubType === '기타 상세설계');

      expect(upperPlan).toHaveLength(1);
      expect(workflow).toHaveLength(1);
      expect(sbWork).toHaveLength(1);
      expect(otherDetail).toHaveLength(1);
    });

    it('[1.1.3.11]과 [1.1.3.1]을 정확히 구분한다', () => {
      const rows = [
        makeRow({ '요약': '[1.1.3.11] SB 작업 항목' }),
        makeRow({ '요약': '[1.1.3.1] 업무 Flow 항목' }),
        makeRow({ '요약': '[1.1.3.11] SB 작업 확장 내용' }), // starts with [1.1.3.11]
      ];

      const result = runFullPipeline(rows);

      expect(result.tickets[0].detailSubType).toBe('SB 작업');
      expect(result.tickets[1].detailSubType).toBe('업무 Flow');
      expect(result.tickets[2].detailSubType).toBe('SB 작업');
    });

    it('SKT/B점검일 존재 시 분석 상태를 최종완료로 판정한다', () => {
      const rows = [
        makeRow({ '[N]SKT/B점검일': '2026-02-15', '상태': '진행중' }),
        makeRow({ '[N]SKT/B점검일': undefined, '상태': '대기' }),
      ];

      const result = runFullPipeline(rows);

      const completedTicket = result.tickets[0];
      const pendingTicket = result.tickets[1];

      expect(completedTicket.analysisStatus).toBe('최종완료');
      expect(completedTicket.isCompleted).toBe(true);
      expect(completedTicket.originalStatus).toBe('진행중'); // 원본 보존

      expect(pendingTicket.analysisStatus).toBe('대기');
      expect(pendingTicket.isCompleted).toBe(false);
    });

    it('여러 월에 걸친 기간의 월별 배분을 정확히 수행한다', () => {
      const rows = [
        makeRow({ '[N]계획시작일': '2026-01-20', '[N]계획종료일': '2026-03-10' }),
      ];

      const result = runFullPipeline(rows);

      // 계획시작일 월 × 2 담당자(wbs, sktb) = 2 레코드
      expect(result.monthlyAllocations).toHaveLength(2);

      const wbsMonths = result.monthlyAllocations
        .filter(a => a.assigneeType === 'wbs')
        .map(a => a.month)
        .sort();
      expect(wbsMonths).toEqual(['2026-01']);
    });

    it('계획시작일=계획종료일인 경우 해당 월 1회 배분한다', () => {
      const rows = [
        makeRow({ '[N]계획시작일': '2026-03-15', '[N]계획종료일': '2026-03-15' }),
      ];

      const result = runFullPipeline(rows);

      // 1개월 × 2 담당자 = 2 레코드
      expect(result.monthlyAllocations).toHaveLength(2);
      expect(result.monthlyAllocations[0].month).toBe('2026-03');
    });

    it('종료일이 시작일보다 이르면 해당 행을 오류로 분류한다', () => {
      const rows = [
        makeRow({ '[N]계획시작일': '2026-03-10', '[N]계획종료일': '2026-01-20' }),
      ];

      const result = runFullPipeline(rows);

      expect(result.monthlyAllocations).toHaveLength(0);
      const dateWarning = result.warnings.find(w => w.type === 'invalid_date_range');
      expect(dateWarning).toBeDefined();
    });

    it('담당자 또는 Track이 비어 있는 경우 "미지정"으로 처리한다', () => {
      const rows = [
        makeRow({ '[N]WBS 담당자': '', '[N]SKT/B 담당자': '  ', '[N]WBS Level6': undefined }),
      ];

      const result = runFullPipeline(rows);

      expect(result.tickets[0].wbsAssignee).toBe('미지정');
      expect(result.tickets[0].sktbAssignee).toBe('미지정');
      expect(result.tickets[0].track).toBe('미지정');
    });

    it('동일 Ticket의 동일 월 중복 집계를 방지한다', () => {
      const rows = [
        makeRow({ '[N]계획시작일': '2026-01-01', '[N]계획종료일': '2026-01-31' }),
      ];

      const result = runFullPipeline(rows);

      // 1개월 × 2 담당자 = 2 (중복 없음)
      expect(result.monthlyAllocations).toHaveLength(2);

      const wbsJan = result.monthlyAllocations.filter(
        a => a.assigneeType === 'wbs' && a.month === '2026-01'
      );
      expect(wbsJan).toHaveLength(1);
    });

    it('완료 건수를 SKT/B점검일 기준 월로 집계한다', () => {
      const rows = [
        makeRow({
          '[N]계획시작일': '2026-01-01',
          '[N]계획종료일': '2026-02-28',
          '[N]SKT/B점검일': '2026-03-15', // 계획 기간 밖의 점검일
          '상태': '완료',
        }),
      ];

      const result = runFullPipeline(rows);

      expect(result.completionRecords).toHaveLength(1);
      expect(result.completionRecords[0].completionMonth).toBe('2026-03');
    });
  });

  describe('KPI 계산 통합', () => {
    it('전체 KPI 수치를 정확하게 계산한다', () => {
      const rows = [
        makeRow({ '요약': '[1.1.1] 상위기획 1' }),
        makeRow({ '요약': '[1.1.1] 상위기획 2', '[N]SKT/B점검일': '2026-02-10' }),
        makeRow({ '요약': '[1.1.3.1] 업무 Flow 1' }),
        makeRow({ '요약': '[1.1.3.11] SB 작업 1' }),
        makeRow({ '요약': '[1.1.3.2] 기타 상세설계 1' }),
        makeRow({ '요약': '[2.0.0] 기타', '[N]진척집계대상': 'Y' }), // excluded
      ];

      const result = runFullPipeline(rows);
      const kpi = computeKPI(result.tickets, result.metadata);

      expect(kpi.totalLoadedRows).toBe(6);
      expect(kpi.targetYRows).toBe(6);
      expect(kpi.analyzedTickets).toBe(5); // 1 excluded
      expect(kpi.upperPlanCount).toBe(2);
      expect(kpi.detailDesignCount).toBe(3);
      expect(kpi.workflowCount).toBe(1);
      expect(kpi.sbWorkCount).toBe(1);
      expect(kpi.otherDetailCount).toBe(1);
      expect(kpi.completedCount).toBe(1);
      expect(kpi.excludedErrorCount).toBe(1);
    });

    it('KPI 합계 불변량: upperPlan + detailDesign = analyzedTickets', () => {
      const rows = [
        makeRow({ '요약': '[1.1.1] A' }),
        makeRow({ '요약': '[1.1.3.1] B' }),
        makeRow({ '요약': '[1.1.3.11] C' }),
        makeRow({ '요약': '[1.1.3.5] D' }),
      ];

      const result = runFullPipeline(rows);
      const kpi = computeKPI(result.tickets, result.metadata);

      expect(kpi.upperPlanCount + kpi.detailDesignCount).toBe(kpi.analyzedTickets);
    });

    it('KPI 합계 불변량: workflow + sbWork + otherDetail = detailDesign', () => {
      const rows = [
        makeRow({ '요약': '[1.1.3.1] A' }),
        makeRow({ '요약': '[1.1.3.11] B' }),
        makeRow({ '요약': '[1.1.3.5] C' }),
        makeRow({ '요약': '[1.1.3] D' }),
      ];

      const result = runFullPipeline(rows);
      const kpi = computeKPI(result.tickets, result.metadata);

      expect(kpi.workflowCount + kpi.sbWorkCount + kpi.otherDetailCount).toBe(kpi.detailDesignCount);
    });
  });
});

// ===== 필터 일관성 테스트 =====

describe('통합 테스트: 필터 적용 일관성', () => {
  /** 다양한 데이터를 가진 분석 결과를 생성한다 */
  function createDiverseResult(): AnalysisResult {
    const rows = [
      makeRow({ '요약': '[1.1.1] 상위기획 A', '[N]WBS 담당자': '홍길동', '[N]SKT/B 담당자': '김철수', '[N]WBS Level6': 'Track A', '[N]계획시작일': '2026-01-01', '[N]계획종료일': '2026-02-28' }),
      makeRow({ '요약': '[1.1.1] 상위기획 B', '[N]WBS 담당자': '이영희', '[N]SKT/B 담당자': '박민수', '[N]WBS Level6': 'Track B', '[N]계획시작일': '2026-02-01', '[N]계획종료일': '2026-03-31' }),
      makeRow({ '요약': '[1.1.3.1] 업무 Flow A', '[N]WBS 담당자': '홍길동', '[N]SKT/B 담당자': '김철수', '[N]WBS Level6': 'Track A', '[N]계획시작일': '2026-01-15', '[N]계획종료일': '2026-01-31' }),
      makeRow({ '요약': '[1.1.3.11] SB 작업 A', '[N]WBS 담당자': '이영희', '[N]SKT/B 담당자': '박민수', '[N]WBS Level6': 'Track B', '[N]계획시작일': '2026-03-01', '[N]계획종료일': '2026-04-30', '[N]SKT/B점검일': '2026-04-15' }),
      makeRow({ '요약': '[1.1.3.2] 기타 상세설계', '[N]WBS 담당자': '최수진', '[N]SKT/B 담당자': '김철수', '[N]WBS Level6': 'Track C', '[N]계획시작일': '2026-05-01', '[N]계획종료일': '2026-06-30' }),
    ];

    return runFullPipeline(rows);
  }

  it('빈 필터 적용 시 전체 데이터가 반환된다', () => {
    const result = createDiverseResult();
    const filtered = applyFilters(
      result.tickets,
      result.monthlyAllocations,
      result.completionRecords,
      emptyFilter()
    );

    expect(filtered.tickets).toHaveLength(result.tickets.length);
    expect(filtered.allocations).toHaveLength(result.monthlyAllocations.length);
    expect(filtered.completions).toHaveLength(result.completionRecords.length);
  });

  it('taskType 필터 적용 시 해당 유형만 반환된다', () => {
    const result = createDiverseResult();
    const filter: FilterState = {
      ...emptyFilter(),
      taskTypes: ['상위기획'],
    };

    const filtered = applyFilters(
      result.tickets,
      result.monthlyAllocations,
      result.completionRecords,
      filter
    );

    // 모든 ticket이 상위기획이어야 한다
    expect(filtered.tickets.every(t => t.taskType === '상위기획')).toBe(true);
    // allocation도 해당 ticket의 것만 포함
    const ticketIds = new Set(filtered.tickets.map(t => t.id));
    expect(filtered.allocations.every(a => ticketIds.has(a.ticketId))).toBe(true);
  });

  it('wbsAssignee 필터 적용 시 해당 담당자 Ticket만 반환된다', () => {
    const result = createDiverseResult();
    const filter: FilterState = {
      ...emptyFilter(),
      wbsAssignees: ['홍길동'],
    };

    const filtered = applyFilters(
      result.tickets,
      result.monthlyAllocations,
      result.completionRecords,
      filter
    );

    expect(filtered.tickets.every(t => t.wbsAssignee === '홍길동')).toBe(true);
  });

  it('track 필터 적용 시 해당 Track의 Ticket만 반환된다', () => {
    const result = createDiverseResult();
    const filter: FilterState = {
      ...emptyFilter(),
      tracks: ['Track A'],
    };

    const filtered = applyFilters(
      result.tickets,
      result.monthlyAllocations,
      result.completionRecords,
      filter
    );

    expect(filtered.tickets.every(t => t.track === 'Track A')).toBe(true);
  });

  it('month 필터 적용 시 해당 월의 allocation만 반환된다', () => {
    const result = createDiverseResult();
    const filter: FilterState = {
      ...emptyFilter(),
      months: ['2026-01'],
    };

    const filtered = applyFilters(
      result.tickets,
      result.monthlyAllocations,
      result.completionRecords,
      filter
    );

    expect(filtered.allocations.every(a => a.month === '2026-01')).toBe(true);
  });

  it('여러 필터 동시 적용 시 AND 조건으로 동작한다', () => {
    const result = createDiverseResult();
    const filter: FilterState = {
      ...emptyFilter(),
      taskTypes: ['상위기획'],
      wbsAssignees: ['홍길동'],
    };

    const filtered = applyFilters(
      result.tickets,
      result.monthlyAllocations,
      result.completionRecords,
      filter
    );

    expect(filtered.tickets.every(t =>
      t.taskType === '상위기획' && t.wbsAssignee === '홍길동'
    )).toBe(true);
  });

  it('필터된 allocation의 ticketId는 필터된 ticket에 존재한다', () => {
    const result = createDiverseResult();
    const filter: FilterState = {
      ...emptyFilter(),
      tracks: ['Track B'],
    };

    const filtered = applyFilters(
      result.tickets,
      result.monthlyAllocations,
      result.completionRecords,
      filter
    );

    const ticketIds = new Set(filtered.tickets.map(t => t.id));
    expect(filtered.allocations.every(a => ticketIds.has(a.ticketId))).toBe(true);
    expect(filtered.completions.every(c => ticketIds.has(c.ticketId))).toBe(true);
  });

  it('필터 적용 후 KPI 계산도 일관성을 유지한다', () => {
    const result = createDiverseResult();
    const filter: FilterState = {
      ...emptyFilter(),
      taskTypes: ['상세설계'],
    };

    const filtered = applyFilters(
      result.tickets,
      result.monthlyAllocations,
      result.completionRecords,
      filter
    );

    // 필터된 결과에 대한 KPI 계산
    const kpi = computeKPI(filtered.tickets, {
      ...result.metadata,
      targetRows: filtered.tickets.length,
    });

    // 상세설계만 필터했으므로 상위기획은 0
    expect(kpi.upperPlanCount).toBe(0);
    expect(kpi.detailDesignCount).toBe(filtered.tickets.length);
    expect(kpi.workflowCount + kpi.sbWorkCount + kpi.otherDetailCount).toBe(kpi.detailDesignCount);
  });

  it('analysisStatus 필터로 최종완료 건만 조회할 수 있다', () => {
    const result = createDiverseResult();
    const filter: FilterState = {
      ...emptyFilter(),
      analysisStatuses: ['최종완료'],
    };

    const filtered = applyFilters(
      result.tickets,
      result.monthlyAllocations,
      result.completionRecords,
      filter
    );

    expect(filtered.tickets.every(t => t.analysisStatus === '최종완료')).toBe(true);
    expect(filtered.tickets.every(t => t.isCompleted === true)).toBe(true);
  });
});

// ===== 오류 케이스 테스트 =====

describe('통합 테스트: 오류 파일 처리', () => {
  it('시트가 없는 경우 올바른 오류를 반환한다', () => {
    const parsed: ParseExcelResult = {
      sheetNames: ['다른시트', 'Sheet1'],
      targetSheet: null,
    };

    const validation = validateSchema(parsed);

    expect(validation.valid).toBe(false);
    if (!validation.valid) {
      expect(validation.error.type).toBe('missing_sheet');
      expect(validation.error.message).toContain(REQUIRED_SHEET_NAME);
    }
  });

  it('필수 컬럼이 누락된 경우 누락 컬럼명을 포함한 오류를 반환한다', () => {
    const parsed: ParseExcelResult = {
      sheetNames: [REQUIRED_SHEET_NAME],
      targetSheet: {
        headers: ['요약', '상태', '[N]계획시작일'], // 10개 누락
        rows: [],
      },
    };

    const validation = validateSchema(parsed);

    expect(validation.valid).toBe(false);
    if (!validation.valid) {
      expect(validation.error.type).toBe('missing_columns');
      expect(validation.error.details).toBeDefined();
      expect(validation.error.details!.length).toBe(10);
      expect(validation.error.details).toContain('키');
      expect(validation.error.details).toContain('[N]진척집계대상');
      expect(validation.error.details).toContain('[N]SKT/B점검일');
      // 모듈명은 필수 컬럼이므로 누락 목록에 포함된다
      expect(validation.error.details).toContain('[N]모듈명');
      // SBF_도메인은 더 이상 필수 컬럼이 아니므로 누락 목록에 없다
      expect(validation.error.details).not.toContain('[N]SBF_도메인');
    }
  });

  it('분석 대상 행이 없는 경우 빈 결과를 반환한다', () => {
    const rows = [
      makeRow({ '[N]진척집계대상': 'N' }),
      makeRow({ '[N]진척집계대상': '' }),
    ];

    const result = runFullPipeline(rows);

    expect(result.metadata.targetRows).toBe(0);
    expect(result.tickets).toHaveLength(0);
    expect(result.monthlyAllocations).toHaveLength(0);
  });

  it('모든 행이 분류 불가일 때 excludedRows가 정확하다', () => {
    const rows = [
      makeRow({ '요약': '[2.0.0] 기타 업무' }),
      makeRow({ '요약': '[9.9.9] 관리 작업' }),
      makeRow({ '요약': '접두사 없는 제목' }),
    ];

    const result = runFullPipeline(rows);

    expect(result.metadata.excludedRows).toBe(3);
    expect(result.tickets).toHaveLength(0);
    expect(result.warnings.filter(w => w.type === 'unclassified_row')).toHaveLength(3);
  });

  it('날짜가 누락된 행은 월별 배분에서 제외되지만 전체 건수에는 포함된다', () => {
    const rows = [
      makeRow({ '[N]계획시작일': undefined, '[N]계획종료일': '2026-03-10' }),
      makeRow({ '[N]계획시작일': '2026-01-01', '[N]계획종료일': undefined }),
      makeRow({ '[N]계획시작일': '2026-01-01', '[N]계획종료일': '2026-02-28' }), // 정상
    ];

    const result = runFullPipeline(rows);

    expect(result.tickets).toHaveLength(3); // 전체 건수에는 포함
    expect(result.warnings.filter(w => w.type === 'missing_date')).toHaveLength(2);

    // 정상 행만 배분 레코드 생성: 시작일 월 × 2 담당자 = 2
    expect(result.monthlyAllocations).toHaveLength(2);
  });

  it('데이터 품질 경고: SKT/B점검일 존재하나 담당자 미지정', () => {
    const rows = [
      makeRow({ '[N]SKT/B점검일': '2026-02-15', '[N]SKT/B 담당자': '' }),
    ];

    const result = runFullPipeline(rows);

    const warning = result.warnings.find(w => w.type === 'completion_no_assignee');
    expect(warning).toBeDefined();
    expect(warning!.message).toContain('SKT/B 담당자가 미지정');
  });

  it('빈 파일(행 0개)도 파이프라인 오류 없이 처리된다', () => {
    const result = runFullPipeline([]);

    expect(result.tickets).toHaveLength(0);
    expect(result.monthlyAllocations).toHaveLength(0);
    expect(result.completionRecords).toHaveLength(0);
    expect(result.metadata.totalRows).toBe(0);
  });
});



