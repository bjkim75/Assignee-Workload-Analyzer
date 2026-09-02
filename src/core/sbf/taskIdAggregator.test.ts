import { describe, it, expect } from 'vitest';
import type { ParsedTicket } from '../types';
import type { TaskIdGroup, SbfTicket } from './types';
import {
  classifyIdType,
  aggregateByTaskId,
  computeTaskIdStatus,
  computeCompletionRate,
} from './taskIdAggregator';

// ===== Helper =====

function createTestTicket(overrides: Partial<ParsedTicket> = {}): ParsedTicket {
  return {
    id: 'ROW-1',
    hasJiraKey: true,
    jiraKey: 'TEST-1',
    summary: '[1.1.3.1.1]-[업무 Flow]-[업무Flow 초안 작성]-[테스트]',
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
    ...overrides,
  };
}

// ===== classifyIdType =====

describe('classifyIdType', () => {
  it("'B1002'를 SBF_DETAIL_ID로 분류한다", () => {
    expect(classifyIdType('B1002')).toBe('SBF_DETAIL_ID');
  });

  it("'BA074'를 SBF_DETAIL_ID로 분류한다", () => {
    expect(classifyIdType('BA074')).toBe('SBF_DETAIL_ID');
  });

  it("'b3024'를 SBF_DETAIL_ID로 분류한다", () => {
    expect(classifyIdType('b3024')).toBe('SBF_DETAIL_ID');
  });

  it("'RM-BP-P001'를 UPPER_PLANNING_ID로 분류한다", () => {
    expect(classifyIdType('RM-BP-P001')).toBe('UPPER_PLANNING_ID');
  });

  it("'rm-bp-x'를 UPPER_PLANNING_ID로 분류한다 (소문자)", () => {
    expect(classifyIdType('rm-bp-x')).toBe('UPPER_PLANNING_ID');
  });

  it("빈 문자열을 MISSING_ID로 분류한다", () => {
    expect(classifyIdType('')).toBe('MISSING_ID');
  });

  it("'미지정'을 MISSING_ID로 분류한다", () => {
    expect(classifyIdType('미지정')).toBe('MISSING_ID');
  });

  it("'XYZ123'을 UNKNOWN_ID로 분류한다", () => {
    expect(classifyIdType('XYZ123')).toBe('UNKNOWN_ID');
  });
});

// ===== aggregateByTaskId =====

describe('aggregateByTaskId', () => {
  it('sbfTaskId 기준으로 ticket을 그룹핑한다', () => {
    const tickets = [
      createTestTicket({ jiraKey: 'A-1', sbfTaskId: 'B1002' }),
      createTestTicket({ jiraKey: 'A-2', sbfTaskId: 'B1002' }),
      createTestTicket({ jiraKey: 'A-3', sbfTaskId: 'B3024' }),
    ];

    const groups = aggregateByTaskId(tickets);

    expect(groups.length).toBe(2);

    const b1002 = groups.find(g => g.taskId === 'B1002');
    const b3024 = groups.find(g => g.taskId === 'B3024');

    expect(b1002).toBeDefined();
    expect(b1002!.tickets.length).toBe(2);
    expect(b3024).toBeDefined();
    expect(b3024!.tickets.length).toBe(1);
  });

  it('jiraKey가 빈 문자열인 ticket은 제외한다', () => {
    const tickets = [
      createTestTicket({ jiraKey: 'A-1', sbfTaskId: 'B1002' }),
      createTestTicket({ jiraKey: '', sbfTaskId: 'B1002' }),
    ];

    const groups = aggregateByTaskId(tickets);
    const b1002 = groups.find(g => g.taskId === 'B1002');

    expect(b1002!.tickets.length).toBe(1);
  });

  it('동일 jiraKey는 중복 제거하고 경고를 생성한다 (첫 번째 유지)', () => {
    const tickets = [
      createTestTicket({ jiraKey: 'DUP-1', sbfTaskId: 'B1002', originalRowNumber: 1 }),
      createTestTicket({ jiraKey: 'DUP-1', sbfTaskId: 'B1002', originalRowNumber: 2 }),
    ];

    const groups = aggregateByTaskId(tickets);
    const b1002 = groups.find(g => g.taskId === 'B1002')!;

    expect(b1002.tickets.length).toBe(1);
    expect(b1002.tickets[0].originalRowNumber).toBe(1);

    const dupWarning = b1002.warnings.find(w => w.type === 'duplicate_jira_key');
    expect(dupWarning).toBeDefined();
    expect(dupWarning!.message).toContain('DUP-1');
  });

  it('idType, module, tracks, taskName을 올바르게 설정한다', () => {
    const tickets = [
      createTestTicket({
        jiraKey: 'A-1',
        sbfTaskId: 'B1002',
        sbfModule: 'BSS',
        track: 'Track#1',
        wbsLevel7: '결제 처리',
      }),
    ];

    const groups = aggregateByTaskId(tickets);
    const group = groups[0];

    expect(group.idType).toBe('SBF_DETAIL_ID');
    expect(group.module).toBe('BSS');
    expect(group.tracks).toContain('Track#1');
    expect(group.taskName).toBe('결제 처리');
  });

  it('module은 미지정이 아닌 첫 번째 모듈명 값을 사용한다', () => {
    const tickets = [
      createTestTicket({ jiraKey: 'A-1', sbfTaskId: 'B1002', sbfModule: '' }),
      createTestTicket({ jiraKey: 'A-2', sbfTaskId: 'B1002', sbfModule: '[T기획]CVM' }),
      createTestTicket({ jiraKey: 'A-3', sbfTaskId: 'B1002', sbfModule: '[T기획]상담' }),
    ];

    const groups = aggregateByTaskId(tickets);
    const group = groups.find(g => g.taskId === 'B1002')!;

    expect(group.module).toBe('[T기획]CVM');
  });
});

// ===== computeTaskIdStatus =====

describe('computeTaskIdStatus', () => {
  /**
   * 직접 TaskIdGroup에 SbfTicket 배열을 넣어 테스트하기 위한 헬퍼
   */
  function createSbfTicket(overrides: Partial<SbfTicket> = {}): SbfTicket {
    return {
      id: 'ROW-1',
      hasJiraKey: true,
      jiraKey: 'TEST-1',
      summary: '[1.1.3.1.1]-[업무 Flow]-[업무Flow 초안 작성]-[테스트]',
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
        rawText: '업무 Flow 초안 작성',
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

  function createTestGroup(tickets: SbfTicket[]): TaskIdGroup {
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
      completedCount: tickets.filter(t => t.isValidCompletion).length,
      inProgressCount: tickets.filter(t => t.sbfAnalysisStatus === '진행중').length,
      waitingCount: tickets.filter(t => t.sbfAnalysisStatus === '대기').length,
      futureCount: 0,
      excludedCount: 0,
      delayedCount: 0,
      dataIssueCount: 0,
      completionRate: 0,
      connectionStatus: 'unlinked',
      connectionCandidates: [],
      warnings: [],
    };
  }

  it('진행중 ticket이 있으면 가장 앞선 진행중 Milestone을 currentMilestone으로 설정한다', () => {
    const tickets: SbfTicket[] = [
      createSbfTicket({
        jiraKey: 'T-1',
        sbfAnalysisStatus: '진행중',
        milestone: { category: '업무Flow', standardName: 'Flow 상세', rawText: '', order: 600, matched: true },
      }),
      createSbfTicket({
        jiraKey: 'T-2',
        sbfAnalysisStatus: '진행중',
        milestone: { category: '업무Flow', standardName: 'Flow 초안', rawText: '', order: 500, matched: true },
      }),
      createSbfTicket({
        jiraKey: 'T-3',
        sbfAnalysisStatus: '최종완료',
        isValidCompletion: true,
        milestone: { category: '상위기획', standardName: '분석', rawText: '', order: 100, matched: true },
      }),
    ];

    const group = createTestGroup(tickets);
    computeTaskIdStatus(group);

    expect(group.currentMilestone).toBe('Flow 초안');
  });

  it('진행중 없을 때 마지막 완료 다음 대기를 currentMilestone으로 설정한다', () => {
    const tickets: SbfTicket[] = [
      createSbfTicket({
        jiraKey: 'T-1',
        sbfAnalysisStatus: '최종완료',
        isValidCompletion: true,
        milestone: { category: '업무Flow', standardName: 'Flow 초안', rawText: '', order: 500, matched: true },
      }),
      createSbfTicket({
        jiraKey: 'T-2',
        sbfAnalysisStatus: '최종완료',
        isValidCompletion: true,
        milestone: { category: '업무Flow', standardName: 'Flow 상세', rawText: '', order: 600, matched: true },
      }),
      createSbfTicket({
        jiraKey: 'T-3',
        sbfAnalysisStatus: '대기',
        milestone: { category: '업무Flow', standardName: 'Flow 상세보완', rawText: '', order: 700, matched: true },
      }),
      createSbfTicket({
        jiraKey: 'T-4',
        sbfAnalysisStatus: '대기',
        milestone: { category: '업무Flow', standardName: 'Flow Revise', rawText: '', order: 800, matched: true },
      }),
    ];

    const group = createTestGroup(tickets);
    computeTaskIdStatus(group);

    // 마지막 완료: order 600 (Flow 상세), 그 다음 대기: order 700 (Flow 상세보완)
    expect(group.currentMilestone).toBe('Flow 상세보완');
    expect(group.lastCompletedMilestone).toBe('Flow 상세');
  });

  it('모든 유효 ticket이 최종완료이면 currentMilestone을 최종완료로 설정한다', () => {
    const tickets: SbfTicket[] = [
      createSbfTicket({
        jiraKey: 'T-1',
        sbfAnalysisStatus: '최종완료',
        isValidCompletion: true,
        milestone: { category: '업무Flow', standardName: 'Flow 초안', rawText: '', order: 500, matched: true },
      }),
      createSbfTicket({
        jiraKey: 'T-2',
        sbfAnalysisStatus: '최종완료',
        isValidCompletion: true,
        milestone: { category: '업무Flow', standardName: 'Flow 상세', rawText: '', order: 600, matched: true },
      }),
    ];

    const group = createTestGroup(tickets);
    computeTaskIdStatus(group);

    expect(group.currentMilestone).toBe('최종완료');
  });

  it('제외 상태의 ticket은 Milestone 판정에서 무시된다', () => {
    const tickets: SbfTicket[] = [
      createSbfTicket({
        jiraKey: 'T-1',
        sbfAnalysisStatus: '제외',
        milestone: { category: '업무Flow', standardName: 'Flow 초안', rawText: '', order: 500, matched: true },
      }),
      createSbfTicket({
        jiraKey: 'T-2',
        sbfAnalysisStatus: '최종완료',
        isValidCompletion: true,
        milestone: { category: '업무Flow', standardName: 'Flow 상세', rawText: '', order: 600, matched: true },
      }),
    ];

    const group = createTestGroup(tickets);
    computeTaskIdStatus(group);

    // 유효 ticket은 T-2(최종완료) 하나뿐 → 최종완료
    expect(group.currentMilestone).toBe('최종완료');
  });
});

// ===== Milestone 역전 탐지 =====

describe('computeTaskIdStatus - Milestone 역전 탐지', () => {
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
      milestone: { category: '업무Flow', standardName: 'Flow 초안', rawText: '', order: 500, matched: true },
      sbfAnalysisStatus: '진행중',
      isValidCompletion: false,
      delayDays: null,
      dataWarnings: [],
      ...overrides,
    };
  }

  function createTestGroup(tickets: SbfTicket[]): TaskIdGroup {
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
      completedCount: tickets.filter(t => t.isValidCompletion).length,
      inProgressCount: tickets.filter(t => t.sbfAnalysisStatus === '진행중').length,
      waitingCount: tickets.filter(t => t.sbfAnalysisStatus === '대기').length,
      futureCount: 0,
      excludedCount: 0,
      delayedCount: 0,
      dataIssueCount: 0,
      completionRate: 0,
      connectionStatus: 'unlinked',
      connectionCandidates: [],
      warnings: [],
    };
  }

  it('선행 미완료 + 후행 완료 시 milestone_reversal 경고를 추가한다', () => {
    const tickets: SbfTicket[] = [
      createSbfTicket({
        jiraKey: 'T-1',
        sbfAnalysisStatus: '대기', // 선행: order 500 미완료
        milestone: { category: '업무Flow', standardName: 'Flow 초안', rawText: '', order: 500, matched: true },
      }),
      createSbfTicket({
        jiraKey: 'T-2',
        sbfAnalysisStatus: '최종완료', // 후행: order 700 완료
        isValidCompletion: true,
        milestone: { category: '업무Flow', standardName: 'Flow 상세보완', rawText: '', order: 700, matched: true },
      }),
    ];

    const group = createTestGroup(tickets);
    computeTaskIdStatus(group);

    const reversalWarning = group.warnings.find(w => w.type === 'milestone_reversal');
    expect(reversalWarning).toBeDefined();
    expect(reversalWarning!.severity).toBe('warning');
  });

  it('선행 완료 + 후행 미완료 시에는 역전 경고가 없다', () => {
    const tickets: SbfTicket[] = [
      createSbfTicket({
        jiraKey: 'T-1',
        sbfAnalysisStatus: '최종완료', // 선행: order 500 완료
        isValidCompletion: true,
        milestone: { category: '업무Flow', standardName: 'Flow 초안', rawText: '', order: 500, matched: true },
      }),
      createSbfTicket({
        jiraKey: 'T-2',
        sbfAnalysisStatus: '대기', // 후행: order 700 미완료
        milestone: { category: '업무Flow', standardName: 'Flow 상세보완', rawText: '', order: 700, matched: true },
      }),
    ];

    const group = createTestGroup(tickets);
    computeTaskIdStatus(group);

    const reversalWarning = group.warnings.find(w => w.type === 'milestone_reversal');
    expect(reversalWarning).toBeUndefined();
  });
});

// ===== computeCompletionRate =====

describe('computeCompletionRate', () => {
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
      milestone: { category: '업무Flow', standardName: 'Flow 초안', rawText: '', order: 500, matched: true },
      sbfAnalysisStatus: '진행중',
      isValidCompletion: false,
      delayDays: null,
      dataWarnings: [],
      ...overrides,
    };
  }

  it('정상 케이스: 3 completed / 5 valid → 0.6', () => {
    const tickets: SbfTicket[] = [
      createSbfTicket({ jiraKey: 'T-1', sbfAnalysisStatus: '최종완료', isValidCompletion: true }),
      createSbfTicket({ jiraKey: 'T-2', sbfAnalysisStatus: '최종완료', isValidCompletion: true }),
      createSbfTicket({ jiraKey: 'T-3', sbfAnalysisStatus: '최종완료', isValidCompletion: true }),
      createSbfTicket({ jiraKey: 'T-4', sbfAnalysisStatus: '진행중' }),
      createSbfTicket({ jiraKey: 'T-5', sbfAnalysisStatus: '대기' }),
    ];

    const group: TaskIdGroup = {
      taskId: 'B1002',
      taskName: '결제 처리',
      idType: 'SBF_DETAIL_ID',
      module: 'BSS',
      tracks: ['Track#1'],
      tickets,
      currentMilestone: null,
      lastCompletedMilestone: null,
      nextMilestone: null,
      totalCount: 5,
      validCount: 5,
      completedCount: 3,
      inProgressCount: 1,
      waitingCount: 1,
      futureCount: 0,
      excludedCount: 0,
      delayedCount: 0,
      dataIssueCount: 0,
      completionRate: 0,
      connectionStatus: 'unlinked',
      connectionCandidates: [],
      warnings: [],
    };

    const rate = computeCompletionRate(group);
    expect(rate).toBe(0.6);
  });

  it('제외 ticket은 분모에서 빠진다', () => {
    const tickets: SbfTicket[] = [
      createSbfTicket({ jiraKey: 'T-1', sbfAnalysisStatus: '최종완료', isValidCompletion: true }),
      createSbfTicket({ jiraKey: 'T-2', sbfAnalysisStatus: '최종완료', isValidCompletion: true }),
      createSbfTicket({ jiraKey: 'T-3', sbfAnalysisStatus: '진행중' }),
      createSbfTicket({ jiraKey: 'T-4', sbfAnalysisStatus: '제외' }),
    ];

    const group: TaskIdGroup = {
      taskId: 'B1002',
      taskName: '결제 처리',
      idType: 'SBF_DETAIL_ID',
      module: 'BSS',
      tracks: ['Track#1'],
      tickets,
      currentMilestone: null,
      lastCompletedMilestone: null,
      nextMilestone: null,
      totalCount: 4,
      validCount: 4,
      completedCount: 2,
      inProgressCount: 1,
      waitingCount: 0,
      futureCount: 0,
      excludedCount: 1,
      delayedCount: 0,
      dataIssueCount: 0,
      completionRate: 0,
      connectionStatus: 'unlinked',
      connectionCandidates: [],
      warnings: [],
    };

    // denominator = validCount(4) - excludedCount(1) - dateValidation(0) = 3
    // numerator = completedCount(2) → 2/3 = 0.67
    const rate = computeCompletionRate(group);
    expect(rate).toBe(0.67);
  });

  it('분모가 0일 때 0을 반환한다', () => {
    const tickets: SbfTicket[] = [
      createSbfTicket({ jiraKey: 'T-1', sbfAnalysisStatus: '제외' }),
    ];

    const group: TaskIdGroup = {
      taskId: 'B1002',
      taskName: '결제 처리',
      idType: 'SBF_DETAIL_ID',
      module: 'BSS',
      tracks: ['Track#1'],
      tickets,
      currentMilestone: null,
      lastCompletedMilestone: null,
      nextMilestone: null,
      totalCount: 1,
      validCount: 1,
      completedCount: 0,
      inProgressCount: 0,
      waitingCount: 0,
      futureCount: 0,
      excludedCount: 1,
      delayedCount: 0,
      dataIssueCount: 0,
      completionRate: 0,
      connectionStatus: 'unlinked',
      connectionCandidates: [],
      warnings: [],
    };

    const rate = computeCompletionRate(group);
    expect(rate).toBe(0);
  });
});
