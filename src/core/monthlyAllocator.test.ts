import { describe, it, expect } from 'vitest';
import { getMonthsInRange, getMonthFromDate, allocateTicket } from './monthlyAllocator';
import type { ParsedTicket } from './types';

describe('getMonthsInRange', () => {
  it('여러 월에 걸친 기간의 모든 월을 반환한다', () => {
    const result = getMonthsInRange('2026-01-20', '2026-03-10');
    expect(result).toEqual(['2026-01', '2026-02', '2026-03']);
  });

  it('시작일=종료일이면 해당 월 1개만 반환한다', () => {
    const result = getMonthsInRange('2026-03-15', '2026-03-15');
    expect(result).toEqual(['2026-03']);
  });

  it('종료일이 시작일보다 이르면 빈 배열을 반환한다', () => {
    const result = getMonthsInRange('2026-03-10', '2026-01-20');
    expect(result).toEqual([]);
  });

  it('연도를 넘기는 기간도 정확히 계산한다', () => {
    const result = getMonthsInRange('2025-11-01', '2026-02-28');
    expect(result).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });

  it('유효하지 않은 날짜 문자열이면 빈 배열을 반환한다', () => {
    expect(getMonthsInRange('invalid', '2026-01-01')).toEqual([]);
    expect(getMonthsInRange('2026-01-01', 'invalid')).toEqual([]);
  });
});

describe('getMonthFromDate', () => {
  it('YYYY-MM-DD에서 YYYY-MM을 추출한다', () => {
    expect(getMonthFromDate('2026-03-15')).toBe('2026-03');
  });

  it('월 초 날짜도 정확히 추출한다', () => {
    expect(getMonthFromDate('2026-01-01')).toBe('2026-01');
  });
});

describe('allocateTicket', () => {
  function createTestTicket(overrides: Partial<ParsedTicket> = {}): ParsedTicket {
    return {
      id: 'TICKET-1',
      hasJiraKey: true,
      jiraKey: 'TICKET-1',
      summary: '[1.1.1] 상위기획 테스트',
      taskType: '상위기획',
      detailSubType: null,
      originalStatus: '진행중',
      analysisStatus: '진행중',
      isCompleted: false,
      planStartDate: '2026-01-20',
      planEndDate: '2026-03-10',
      inspectionDate: null,
      wbsAssignee: '홍길동',
      sktbAssignee: '김철수',
      sbfModule: 'BSS',
      sbfTaskId: 'SBF-001',
      track: 'Track A',
      taskDescription: '',
      wbsLevel7: 'Level7-1',
      originalRowNumber: 5,
      ...overrides,
    };
  }

  it('유효한 날짜 범위에서 올바른 수의 배분 레코드를 생성한다', () => {
    const ticket = createTestTicket();
    const result = allocateTicket(ticket);

    // 계획시작일(2026-01) 월에 1회 × 2 담당자(wbs, sktb) = 2개 레코드
    expect(result.allocations).toHaveLength(2);
    expect(result.warnings).toHaveLength(0);
    expect(result.completionRecords).toHaveLength(0);
  });

  it('WBS와 SKT/B 담당자 각각에 대해 배분 레코드를 생성한다', () => {
    const ticket = createTestTicket();
    const result = allocateTicket(ticket);

    const wbsAllocations = result.allocations.filter(a => a.assigneeType === 'wbs');
    const sktbAllocations = result.allocations.filter(a => a.assigneeType === 'sktb');

    expect(wbsAllocations).toHaveLength(1);
    expect(sktbAllocations).toHaveLength(1);

    // 모든 WBS 배분은 wbsAssignee 이름을 갖는다
    wbsAllocations.forEach(a => {
      expect(a.assigneeName).toBe('홍길동');
    });
    sktbAllocations.forEach(a => {
      expect(a.assigneeName).toBe('김철수');
    });
  });

  it('계획시작일이 null이면 missing_date 경고를 생성한다', () => {
    const ticket = createTestTicket({ planStartDate: null });
    const result = allocateTicket(ticket);

    expect(result.allocations).toHaveLength(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0].type).toBe('missing_date');
    expect(result.warnings[0].field).toBe('[N]계획시작일');
  });

  it('계획종료일이 null이면 missing_date 경고를 생성한다', () => {
    const ticket = createTestTicket({ planEndDate: null });
    const result = allocateTicket(ticket);

    expect(result.allocations).toHaveLength(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0].type).toBe('missing_date');
    expect(result.warnings[0].field).toBe('[N]계획종료일');
  });

  it('종료일이 시작일보다 이르면 invalid_date_range 경고를 생성한다', () => {
    const ticket = createTestTicket({
      planStartDate: '2026-03-10',
      planEndDate: '2026-01-20',
    });
    const result = allocateTicket(ticket);

    expect(result.allocations).toHaveLength(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0].type).toBe('invalid_date_range');
  });

  it('완료된 Ticket에서 CompletionRecord를 생성한다', () => {
    const ticket = createTestTicket({
      isCompleted: true,
      analysisStatus: '최종완료',
      inspectionDate: '2026-02-15',
    });
    const result = allocateTicket(ticket);

    expect(result.completionRecords).toHaveLength(1);
    expect(result.completionRecords[0].completionMonth).toBe('2026-02');
    expect(result.completionRecords[0].sktbAssignee).toBe('김철수');
    expect(result.completionRecords[0].taskType).toBe('상위기획');
  });

  it('완료 + SKT/B 담당자 미지정 시 completion_no_assignee 경고를 생성한다', () => {
    const ticket = createTestTicket({
      isCompleted: true,
      analysisStatus: '최종완료',
      inspectionDate: '2026-02-15',
      sktbAssignee: '미지정',
    });
    const result = allocateTicket(ticket);

    expect(result.completionRecords).toHaveLength(1);
    const completionWarning = result.warnings.find(w => w.type === 'completion_no_assignee');
    expect(completionWarning).toBeDefined();
    expect(completionWarning!.message).toContain('SKT/B 담당자가 미지정');
  });

  it('taskType이 null이면 배분을 생성하지 않는다', () => {
    const ticket = createTestTicket({ taskType: null });
    const result = allocateTicket(ticket);

    expect(result.allocations).toHaveLength(0);
    expect(result.completionRecords).toHaveLength(0);
    expect(result.warnings).toHaveLength(0);
  });

  it('동일 Ticket에서 동일 담당자/월 중복 배분을 방지한다', () => {
    const ticket = createTestTicket({
      planStartDate: '2026-01-01',
      planEndDate: '2026-01-31',
    });
    const result = allocateTicket(ticket);

    // 1개 월 × 2 담당자 = 2개 (중복 없음)
    expect(result.allocations).toHaveLength(2);

    const wbsJan = result.allocations.filter(
      a => a.assigneeType === 'wbs' && a.month === '2026-01'
    );
    expect(wbsJan).toHaveLength(1);
  });

  it('배분 레코드에 taskType, detailSubType, track이 올바르게 포함된다', () => {
    const ticket = createTestTicket({
      taskType: '상세설계',
      detailSubType: 'SB 작업',
      track: 'Track B',
      planStartDate: '2026-05-01',
      planEndDate: '2026-05-31',
    });
    const result = allocateTicket(ticket);

    result.allocations.forEach(a => {
      expect(a.taskType).toBe('상세설계');
      expect(a.detailSubType).toBe('SB 작업');
      expect(a.track).toBe('Track B');
    });
  });
});


