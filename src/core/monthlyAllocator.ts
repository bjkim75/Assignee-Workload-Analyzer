import type {
  ParsedTicket,
  MonthlyAllocation,
  CompletionRecord,
  DataQualityWarning,
} from './types';

export interface AllocationResult {
  allocations: MonthlyAllocation[];
  completionRecords: CompletionRecord[];
  warnings: DataQualityWarning[];
}

/**
 * 유효한 날짜 범위에서 겹치는 모든 월(YYYY-MM)을 반환한다.
 * start <= end 이어야 하며, 같은 날짜면 해당 월 1개 반환.
 * end < start이면 빈 배열 반환.
 * 유효하지 않은 날짜 문자열이면 빈 배열 반환.
 */
export function getMonthsInRange(startDate: string, endDate: string): string[] {
  const start = new Date(startDate);
  const end = new Date(endDate);

  if (isNaN(start.getTime()) || isNaN(end.getTime())) return [];
  if (end < start) return [];

  const months: string[] = [];
  const current = new Date(start.getFullYear(), start.getMonth(), 1);
  const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);

  while (current <= endMonth) {
    const year = current.getFullYear();
    const month = String(current.getMonth() + 1).padStart(2, '0');
    months.push(`${year}-${month}`);
    current.setMonth(current.getMonth() + 1);
  }

  return months;
}

/**
 * 날짜 문자열(YYYY-MM-DD)에서 월(YYYY-MM)을 추출한다.
 */
export function getMonthFromDate(date: string): string {
  return date.substring(0, 7);
}

/**
 * Ticket 하나에 대해 월별 배분 레코드와 완료 레코드를 생성한다.
 * - 계획시작일~계획종료일 기간의 모든 월에 대해 MonthlyAllocation 생성
 * - WBS 담당자와 SKT/B 담당자 각각에 대해 배분 (assigneeType: 'wbs' | 'sktb')
 * - 동일 Ticket은 동일 담당자/월/조건에서 1회만 집계
 * - SKT/B점검일이 있으면 CompletionRecord 생성
 * - 날짜 누락/역전 시 DataQualityWarning 생성
 */
export function allocateTicket(ticket: ParsedTicket): AllocationResult {
  const allocations: MonthlyAllocation[] = [];
  const completionRecords: CompletionRecord[] = [];
  const warnings: DataQualityWarning[] = [];

  // taskType이 null이면 배분 대상이 아님
  if (ticket.taskType === null) {
    return { allocations, completionRecords, warnings };
  }

  // 계획시작일 또는 계획종료일 누락 검사
  if (ticket.planStartDate === null || ticket.planEndDate === null) {
    warnings.push({
      ticketId: ticket.id,
      rowNumber: ticket.originalRowNumber,
      type: 'missing_date',
      message: `계획시작일 또는 계획종료일이 누락되어 월별 배분에서 제외됩니다.`,
      field: ticket.planStartDate === null ? '[N]계획시작일' : '[N]계획종료일',
    });
  } else {
    // 날짜 역전 검사
    const start = new Date(ticket.planStartDate);
    const end = new Date(ticket.planEndDate);

    if (end < start) {
      warnings.push({
        ticketId: ticket.id,
        rowNumber: ticket.originalRowNumber,
        type: 'invalid_date_range',
        message: `계획종료일(${ticket.planEndDate})이 계획시작일(${ticket.planStartDate})보다 이릅니다.`,
      });
    } else {
      // 계획시작일 월에 1회만 배분
      const month = getMonthFromDate(ticket.planStartDate);

      // WBS 담당자 배분
      allocations.push({
        ticketId: ticket.id,
        month,
        assigneeType: 'wbs',
        assigneeName: ticket.wbsAssignee,
        taskType: ticket.taskType,
        detailSubType: ticket.detailSubType,
        track: ticket.track,
      });

      // SKT/B 담당자 배분
      allocations.push({
        ticketId: ticket.id,
        month,
        assigneeType: 'sktb',
        assigneeName: ticket.sktbAssignee,
        taskType: ticket.taskType,
        detailSubType: ticket.detailSubType,
        track: ticket.track,
      });
    }
  }

  // 완료 레코드 생성: isCompleted이고 inspectionDate가 있는 경우
  if (ticket.isCompleted && ticket.inspectionDate !== null) {
    const completionMonth = getMonthFromDate(ticket.inspectionDate);

    completionRecords.push({
      ticketId: ticket.id,
      completionMonth,
      sktbAssignee: ticket.sktbAssignee,
      taskType: ticket.taskType,
      detailSubType: ticket.detailSubType,
      track: ticket.track,
    });

    // SKT/B 담당자 미지정 + 점검일 존재 시 경고
    if (ticket.sktbAssignee === '미지정') {
      warnings.push({
        ticketId: ticket.id,
        rowNumber: ticket.originalRowNumber,
        type: 'completion_no_assignee',
        message: `SKT/B점검일이 존재하나 SKT/B 담당자가 미지정입니다.`,
      });
    }
  }

  return { allocations, completionRecords, warnings };
}


