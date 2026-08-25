import type {
  ParsedTicket,
  MonthlyAllocation,
  CompletionRecord,
  FilterState,
  KPISummary,
  AnalysisMetadata,
  TaskMainType,
  DetailSubType,
} from './types';

export interface FilteredData {
  tickets: ParsedTicket[];
  allocations: MonthlyAllocation[];
  completions: CompletionRecord[];
}

/**
 * FilterState를 기반으로 tickets, allocations, completions를 필터링한다.
 *
 * 필터 규칙:
 * - 각 필터 배열이 비어 있으면 해당 필터는 적용하지 않음 (전체 통과)
 * - year: 계획시작일/계획종료일이 해당 연도에 걸치는 Ticket만 포함
 * - months: 해당 월에 배분이 있는 Ticket만 포함
 * - taskTypes, detailSubTypes: 업무 유형 기반 필터
 * - originalStatuses, analysisStatuses: 상태 기반 필터
 * - wbsAssignees, sktbAssignees: 담당자 기반 필터
 * - sbfDomains, tracks, wbsLevel7s: 도메인/Track 기반 필터
 */
export function applyFilters(
  tickets: ParsedTicket[],
  allocations: MonthlyAllocation[],
  completions: CompletionRecord[],
  filters: FilterState
): FilteredData {
  // 1. Ticket 필터링
  const filteredTickets = tickets.filter((ticket) => {
    // year 필터
    if (filters.year !== null) {
      const yearStr = String(filters.year);
      const startYear = ticket.planStartDate?.substring(0, 4);
      const endYear = ticket.planEndDate?.substring(0, 4);
      // Ticket의 날짜 범위가 해당 연도에 걸치는지 확인
      if (startYear && endYear) {
        if (endYear < yearStr || startYear > yearStr) return false;
      } else if (startYear) {
        if (startYear !== yearStr) return false;
      } else if (endYear) {
        if (endYear !== yearStr) return false;
      }
      // 날짜 없는 경우는 통과 (누락 경고는 별도 처리)
    }

    // taskTypes 필터
    if (filters.taskTypes.length > 0) {
      if (ticket.taskType === null) return false;
      if (!filters.taskTypes.includes(ticket.taskType)) return false;
    }

    // detailSubTypes 필터
    if (filters.detailSubTypes.length > 0) {
      if (ticket.detailSubType === null) return false;
      if (!filters.detailSubTypes.includes(ticket.detailSubType)) return false;
    }

    // originalStatuses 필터
    if (filters.originalStatuses.length > 0) {
      if (!filters.originalStatuses.includes(ticket.originalStatus)) return false;
    }

    // analysisStatuses 필터
    if (filters.analysisStatuses.length > 0) {
      if (!filters.analysisStatuses.includes(ticket.analysisStatus)) return false;
    }

    // wbsAssignees 필터
    if (filters.wbsAssignees.length > 0) {
      if (!filters.wbsAssignees.includes(ticket.wbsAssignee)) return false;
    }

    // sktbAssignees 필터
    if (filters.sktbAssignees.length > 0) {
      if (!filters.sktbAssignees.includes(ticket.sktbAssignee)) return false;
    }

    // sbfDomains 필터
    if (filters.sbfDomains.length > 0) {
      if (!filters.sbfDomains.includes(ticket.sbfDomain)) return false;
    }

    // sbfTaskIds 필터
    if (filters.sbfTaskIds.length > 0) {
      if (!filters.sbfTaskIds.includes(ticket.sbfTaskId)) return false;
    }

    // tracks 필터
    if (filters.tracks.length > 0) {
      if (!filters.tracks.includes(ticket.track)) return false;
    }

    // wbsLevel7s 필터
    if (filters.wbsLevel7s.length > 0) {
      if (!filters.wbsLevel7s.includes(ticket.wbsLevel7)) return false;
    }

    return true;
  });

  // 2. 필터된 Ticket ID Set 생성
  const ticketIdSet = new Set(filteredTickets.map((t) => t.id));

  // 3. Allocation 필터링 (Ticket ID 기반 + months 필터)
  let filteredAllocations = allocations.filter((a) => ticketIdSet.has(a.ticketId));

  if (filters.months.length > 0) {
    filteredAllocations = filteredAllocations.filter((a) =>
      filters.months.includes(a.month)
    );
  }

  // 4. Completion 필터링 (Ticket ID 기반 + months 필터)
  let filteredCompletions = completions.filter((c) => ticketIdSet.has(c.ticketId));

  if (filters.months.length > 0) {
    filteredCompletions = filteredCompletions.filter((c) =>
      filters.months.includes(c.completionMonth)
    );
  }

  return {
    tickets: filteredTickets,
    allocations: filteredAllocations,
    completions: filteredCompletions,
  };
}

/**
 * KPI 수치를 계산한다.
 */
export function computeKPI(
  tickets: ParsedTicket[],
  metadata: AnalysisMetadata
): KPISummary {
  let upperPlanCount = 0;
  let detailDesignCount = 0;
  let workflowCount = 0;
  let sbWorkCount = 0;
  let otherDetailCount = 0;
  let completedCount = 0;

  for (const ticket of tickets) {
    if (ticket.taskType === '상위기획') {
      upperPlanCount++;
    } else if (ticket.taskType === '상세설계') {
      detailDesignCount++;
      if (ticket.detailSubType === '업무 Flow') {
        workflowCount++;
      } else if (ticket.detailSubType === 'SB 작업') {
        sbWorkCount++;
      } else if (ticket.detailSubType === '기타 상세설계') {
        otherDetailCount++;
      }
    }

    if (ticket.isCompleted) {
      completedCount++;
    }
  }

  const analyzedTickets = upperPlanCount + detailDesignCount;

  return {
    totalLoadedRows: metadata.totalRows,
    targetYRows: metadata.targetRows,
    analyzedTickets,
    upperPlanCount,
    detailDesignCount,
    workflowCount,
    sbWorkCount,
    otherDetailCount,
    completedCount,
    excludedErrorCount: metadata.targetRows - analyzedTickets,
  };
}


// ===== 크로스탭 데이터 =====

export interface CrosstabRow {
  assignee: string;
  monthlyData: Record<string, number>;
  total: number;
}

export interface CrosstabData {
  rows: CrosstabRow[];
  months: string[];
  grandTotal: number;
}

/**
 * 담당자×월 크로스탭 데이터를 계산한다.
 * groupBy로 WBS 담당자 또는 SKT/B 담당자 기준을 선택한다.
 * taskTypeFilter로 특정 업무 유형만 필터링할 수 있다.
 */
export function computeCrosstab(
  allocations: MonthlyAllocation[],
  groupBy: 'wbs' | 'sktb',
  taskTypeFilter?: TaskMainType,
  detailSubTypeFilter?: DetailSubType
): CrosstabData {
  // 필터 적용
  let filtered = allocations.filter((a) => a.assigneeType === groupBy);

  if (taskTypeFilter) {
    filtered = filtered.filter((a) => a.taskType === taskTypeFilter);
  }

  if (detailSubTypeFilter) {
    filtered = filtered.filter((a) => a.detailSubType === detailSubTypeFilter);
  }

  // 월 목록 수집 (정렬)
  const monthSet = new Set<string>();
  filtered.forEach((a) => monthSet.add(a.month));
  const months = Array.from(monthSet).sort();

  // 담당자별 집계
  const assigneeMap = new Map<string, Record<string, number>>();

  for (const alloc of filtered) {
    const assignee = alloc.assigneeName;
    if (!assigneeMap.has(assignee)) {
      assigneeMap.set(assignee, {});
    }
    const monthData = assigneeMap.get(assignee)!;
    monthData[alloc.month] = (monthData[alloc.month] || 0) + 1;
  }

  // 행 데이터 구성
  const rows: CrosstabRow[] = [];
  let grandTotal = 0;

  for (const [assignee, monthlyData] of assigneeMap) {
    const total = Object.values(monthlyData).reduce((sum, v) => sum + v, 0);
    grandTotal += total;
    rows.push({ assignee, monthlyData, total });
  }

  // 담당자 이름 기준 정렬 ("미지정"은 마지막)
  rows.sort((a, b) => {
    if (a.assignee === '미지정') return 1;
    if (b.assignee === '미지정') return -1;
    return a.assignee.localeCompare(b.assignee, 'ko');
  });

  return { rows, months, grandTotal };
}

// ===== Track 분포 =====

export interface TrackDistItem {
  track: string;
  count: number;
  ratio: number;
}

export interface TrackDistribution {
  items: TrackDistItem[];
  total: number;
}

/**
 * Track별 분포(건수 및 비율)를 계산한다.
 * 선택적으로 특정 담당자의 Ticket만 필터링할 수 있다.
 */
export function computeTrackDistribution(
  tickets: ParsedTicket[],
  assigneeField?: 'wbsAssignee' | 'sktbAssignee',
  assigneeName?: string
): TrackDistribution {
  let filtered = tickets;

  if (assigneeField && assigneeName) {
    filtered = tickets.filter((t) => t[assigneeField] === assigneeName);
  }

  const trackMap = new Map<string, number>();
  for (const ticket of filtered) {
    const track = ticket.track;
    trackMap.set(track, (trackMap.get(track) || 0) + 1);
  }

  const total = filtered.length;
  const items: TrackDistItem[] = [];

  for (const [track, count] of trackMap) {
    items.push({
      track,
      count,
      ratio: total > 0 ? count / total : 0,
    });
  }

  // Track 이름 기준 정렬 ("미지정"은 마지막)
  items.sort((a, b) => {
    if (a.track === '미지정') return 1;
    if (b.track === '미지정') return -1;
    return a.track.localeCompare(b.track, 'ko');
  });

  return { items, total };
}

// ===== 담당자별 상세설계 세부분류 집계 =====

export interface DetailSubTypeSummary {
  assignee: string;
  workflow: number;
  sbWork: number;
  otherDetail: number;
  total: number;
}

/**
 * 담당자별 상세설계 세부분류(업무 Flow, SB 작업, 기타 상세설계) 건수를 계산한다.
 */
export function computeDetailSubTypeSummary(
  tickets: ParsedTicket[],
  assigneeField: 'wbsAssignee' | 'sktbAssignee'
): DetailSubTypeSummary[] {
  const assigneeMap = new Map<string, { workflow: number; sbWork: number; otherDetail: number }>();

  for (const ticket of tickets) {
    if (ticket.taskType !== '상세설계') continue;

    const assignee = ticket[assigneeField];
    if (!assigneeMap.has(assignee)) {
      assigneeMap.set(assignee, { workflow: 0, sbWork: 0, otherDetail: 0 });
    }
    const data = assigneeMap.get(assignee)!;

    if (ticket.detailSubType === '업무 Flow') {
      data.workflow++;
    } else if (ticket.detailSubType === 'SB 작업') {
      data.sbWork++;
    } else if (ticket.detailSubType === '기타 상세설계') {
      data.otherDetail++;
    }
  }

  const result: DetailSubTypeSummary[] = [];
  for (const [assignee, data] of assigneeMap) {
    result.push({
      assignee,
      ...data,
      total: data.workflow + data.sbWork + data.otherDetail,
    });
  }

  result.sort((a, b) => {
    if (a.assignee === '미지정') return 1;
    if (b.assignee === '미지정') return -1;
    return a.assignee.localeCompare(b.assignee, 'ko');
  });

  return result;
}

// ===== 완료 건수 월별 집계 =====

export interface CompletionByMonthRow {
  assignee: string;
  monthlyData: Record<string, number>;
  total: number;
}

export interface CompletionByMonth {
  rows: CompletionByMonthRow[];
  months: string[];
  grandTotal: number;
}

/**
 * SKT/B 담당자별 SKT/B점검일 기준 월별 최종완료 건수를 계산한다.
 */
export function computeCompletionByMonth(
  completions: CompletionRecord[]
): CompletionByMonth {
  // 월 목록 수집 (정렬)
  const monthSet = new Set<string>();
  completions.forEach((c) => monthSet.add(c.completionMonth));
  const months = Array.from(monthSet).sort();

  // 담당자별 월별 집계
  const assigneeMap = new Map<string, Record<string, number>>();

  for (const comp of completions) {
    const assignee = comp.sktbAssignee;
    if (!assigneeMap.has(assignee)) {
      assigneeMap.set(assignee, {});
    }
    const monthData = assigneeMap.get(assignee)!;
    monthData[comp.completionMonth] = (monthData[comp.completionMonth] || 0) + 1;
  }

  // 행 데이터 구성
  const rows: CompletionByMonthRow[] = [];
  let grandTotal = 0;

  for (const [assignee, monthlyData] of assigneeMap) {
    const total = Object.values(monthlyData).reduce((sum, v) => sum + v, 0);
    grandTotal += total;
    rows.push({ assignee, monthlyData, total });
  }

  // 담당자 이름 기준 정렬 ("미지정"은 마지막)
  rows.sort((a, b) => {
    if (a.assignee === '미지정') return 1;
    if (b.assignee === '미지정') return -1;
    return a.assignee.localeCompare(b.assignee, 'ko');
  });

  return { rows, months, grandTotal };
}

