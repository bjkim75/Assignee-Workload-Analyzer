import { describe, it, expect } from 'vitest';
import type { ParsedTicket } from '../../core/types';
import {
  aggregateByTaskId,
  classifyIdType,
  computeCompletionRate,
  computeTaskIdStatus,
} from '../../core/sbf/taskIdAggregator';
import { parseMilestone, parseBracketSections } from '../../core/sbf/milestoneParser';
import { determineSbfStatus } from '../../core/sbf/sbfStatusDeterminer';
import { classifyTaskType } from '../../core/classifier';
import type { TaskIdGroup, SbfTicket } from '../../core/sbf/types';

// ===== Test Helper =====

function createTicket(overrides: Partial<ParsedTicket> = {}): ParsedTicket {
  return {
    id: 'ROW-1',
    hasJiraKey: true,
    jiraKey: 'TEST-1',
    summary: '[1.1.3.1.2]-[업무 Flow]-[업무Flow 초안 작성]-[결제 처리]',
    taskType: '상세설계',
    detailSubType: '업무 Flow',
    originalStatus: '진행중',
    analysisStatus: '진행중',
    isCompleted: false,
    planStartDate: '2026-01-20',
    planEndDate: '2026-03-31',
    inspectionDate: null,
    wbsAssignee: '담당자A',
    sktbAssignee: '담당자B',
    sbfDomain: 'BSS',
    sbfTaskId: 'B1002',
    track: 'Track#1',
    taskDescription: '',
    wbsLevel7: '결제 처리',
    originalRowNumber: 1,
    ...overrides,
  };
}

function createSbfTicket(overrides: Partial<SbfTicket> = {}): SbfTicket {
  return {
    id: 'ROW-1',
    hasJiraKey: true,
    jiraKey: 'TEST-1',
    summary: '[1.1.3.1.2]-[업무 Flow]-[업무Flow 초안 작성]-[결제 처리]',
    taskType: '상세설계',
    detailSubType: '업무 Flow',
    originalStatus: '진행중',
    analysisStatus: '진행중',
    isCompleted: false,
    planStartDate: '2026-01-20',
    planEndDate: '2026-03-31',
    inspectionDate: null,
    wbsAssignee: '담당자A',
    sktbAssignee: '담당자B',
    sbfDomain: 'BSS',
    sbfTaskId: 'B1002',
    track: 'Track#1',
    taskDescription: '',
    wbsLevel7: '결제 처리',
    originalRowNumber: 1,
    milestone: {
      category: '업무Flow',
      standardName: 'Flow 초안',
      rawText: '업무 Flow 업무Flow 초안 작성 결제 처리',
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

function createTestGroup(tickets: SbfTicket[], overrides: Partial<TaskIdGroup> = {}): TaskIdGroup {
  return {
    taskId: 'B1002',
    taskName: '결제 처리',
    idType: 'SBF_DETAIL_ID',
    domain: 'BSS',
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
    excludedCount: tickets.filter(t => t.sbfAnalysisStatus === '제외').length,
    delayedCount: 0,
    dataIssueCount: 0,
    completionRate: 0,
    connectionStatus: 'unlinked',
    connectionCandidates: [],
    warnings: [],
    ...overrides,
  };
}

// ===== 1. 탭 관련: aggregateByTaskId 그룹핑 =====

describe('1. 탭 관련 - aggregateByTaskId 그룹핑', () => {
  it('유효한 ticket이 주어지면 sbfTaskId 기준 그룹을 반환한다', () => {
    const tickets = [
      createTicket({ jiraKey: 'BSS-1', sbfTaskId: 'B1002' }),
      createTicket({ jiraKey: 'BSS-2', sbfTaskId: 'B1002' }),
      createTicket({ jiraKey: 'BSS-3', sbfTaskId: 'B3024' }),
      createTicket({ jiraKey: 'BSS-4', sbfTaskId: 'RM-BP-P001', taskType: '상위기획', detailSubType: null, summary: '[1.1.1.6.20]-[상위기획]-[분석]-[결제]' }),
    ];

    const groups = aggregateByTaskId(tickets);

    expect(groups.length).toBe(3);
    expect(groups.find(g => g.taskId === 'B1002')).toBeDefined();
    expect(groups.find(g => g.taskId === 'B3024')).toBeDefined();
    expect(groups.find(g => g.taskId === 'RM-BP-P001')).toBeDefined();
  });
});

// ===== 2. 분류 정확성 =====

describe('2. 분류 정확성 - classifier 통합 검증', () => {
  it('[1.1.1.6.20...]은 상위기획으로 분류된다', () => {
    const result = classifyTaskType('[1.1.1.6.20]-[상위기획]-[분석]-[결제]');
    expect(result.taskType).toBe('상위기획');
    expect(result.excluded).toBe(false);
  });

  it('[1.1.3.1.3...]은 업무 Flow로 분류된다', () => {
    const result = classifyTaskType('[1.1.3.1.3]-[업무 Flow]-[업무Flow 상세 작성]-[결제]');
    expect(result.taskType).toBe('상세설계');
    expect(result.detailSubType).toBe('업무 Flow');
  });

  it('[1.1.3.11.4...]은 SB 작업으로 분류된다', () => {
    const result = classifyTaskType('[1.1.3.11.4]-[SB 작업]-[스토리보드 작성 v0.8(본안)]-[결제]');
    expect(result.taskType).toBe('상세설계');
    expect(result.detailSubType).toBe('SB 작업');
  });

  it('SB 작업([1.1.3.11...])이 업무 Flow로 오분류되지 않는다', () => {
    const result = classifyTaskType('[1.1.3.11.1]-[SB 작업]-[스토리보드 작성 v0.2(초안)]-[결제]');
    expect(result.detailSubType).not.toBe('업무 Flow');
    expect(result.detailSubType).toBe('SB 작업');
  });
});

// ===== 3. 집계 정확성 =====

describe('3. 집계 정확성 - 고유 Jira Key 기준', () => {
  it('고유 jiraKey 기준으로 Ticket 수를 집계한다', () => {
    const tickets = [
      createTicket({ jiraKey: 'KEY-1', sbfTaskId: 'B1002' }),
      createTicket({ jiraKey: 'KEY-2', sbfTaskId: 'B1002' }),
      createTicket({ jiraKey: 'KEY-3', sbfTaskId: 'B1002' }),
    ];

    const groups = aggregateByTaskId(tickets);
    const group = groups.find(g => g.taskId === 'B1002')!;

    expect(group.totalCount).toBe(3);
  });

  it('빈 jiraKey는 집계에서 제외한다', () => {
    const tickets = [
      createTicket({ jiraKey: 'KEY-1', sbfTaskId: 'B1002' }),
      createTicket({ jiraKey: '', sbfTaskId: 'B1002' }),
      createTicket({ jiraKey: 'KEY-2', sbfTaskId: 'B1002' }),
    ];

    const groups = aggregateByTaskId(tickets);
    const group = groups.find(g => g.taskId === 'B1002')!;

    expect(group.totalCount).toBe(2);
  });

  it('중복 jiraKey는 1건으로 집계하고 duplicate_jira_key 경고를 생성한다', () => {
    const tickets = [
      createTicket({ jiraKey: 'DUP-1', sbfTaskId: 'B1002', originalRowNumber: 10 }),
      createTicket({ jiraKey: 'DUP-1', sbfTaskId: 'B1002', originalRowNumber: 20 }),
      createTicket({ jiraKey: 'KEY-2', sbfTaskId: 'B1002' }),
    ];

    const groups = aggregateByTaskId(tickets);
    const group = groups.find(g => g.taskId === 'B1002')!;

    expect(group.totalCount).toBe(2);
    const dupWarning = group.warnings.find(w => w.type === 'duplicate_jira_key');
    expect(dupWarning).toBeDefined();
    expect(dupWarning!.message).toContain('DUP-1');
  });
});

// ===== 4. Milestone 판정 =====

describe('4. Milestone 판정', () => {
  it('진행중 ticket이 있으면 가장 앞선 진행중 Milestone이 currentMilestone이다', () => {
    const tickets: SbfTicket[] = [
      createSbfTicket({
        jiraKey: 'T-1',
        sbfAnalysisStatus: '최종완료',
        isValidCompletion: true,
        milestone: { category: '업무Flow', standardName: 'Flow 초안', rawText: '', order: 500, matched: true },
      }),
      createSbfTicket({
        jiraKey: 'T-2',
        sbfAnalysisStatus: '진행중',
        milestone: { category: '업무Flow', standardName: 'Flow 상세', rawText: '', order: 600, matched: true },
      }),
      createSbfTicket({
        jiraKey: 'T-3',
        sbfAnalysisStatus: '진행중',
        milestone: { category: '업무Flow', standardName: 'Flow 상세보완', rawText: '', order: 700, matched: true },
      }),
    ];

    const group = createTestGroup(tickets);
    computeTaskIdStatus(group);

    expect(group.currentMilestone).toBe('Flow 상세');
  });

  it('진행중 없음 → 마지막 완료 다음 대기가 currentMilestone이다', () => {
    const tickets: SbfTicket[] = [
      createSbfTicket({
        jiraKey: 'T-1',
        sbfAnalysisStatus: '최종완료',
        isValidCompletion: true,
        milestone: { category: '업무Flow', standardName: 'Flow 초안', rawText: '', order: 500, matched: true },
      }),
      createSbfTicket({
        jiraKey: 'T-2',
        sbfAnalysisStatus: '대기',
        milestone: { category: '업무Flow', standardName: 'Flow 상세', rawText: '', order: 600, matched: true },
      }),
      createSbfTicket({
        jiraKey: 'T-3',
        sbfAnalysisStatus: '대기',
        milestone: { category: '업무Flow', standardName: 'Flow 상세보완', rawText: '', order: 700, matched: true },
      }),
    ];

    const group = createTestGroup(tickets);
    computeTaskIdStatus(group);

    expect(group.currentMilestone).toBe('Flow 상세');
    expect(group.lastCompletedMilestone).toBe('Flow 초안');
  });

  it('모든 ticket 완료 → currentMilestone이 최종완료이다', () => {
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
});

// ===== 5. 상태 판정 =====

describe('5. 상태 판정 - determineSbfStatus', () => {
  it('유효한 점검일이 있으면 최종완료로 판정한다', () => {
    const ticket = createTicket({
      inspectionDate: '2026-02-15',
      planStartDate: '2026-01-20',
      planEndDate: '2026-03-31',
    });

    const result = determineSbfStatus(ticket);

    expect(result.sbfAnalysisStatus).toBe('최종완료');
    expect(result.isValidCompletion).toBe(true);
  });

  it('점검일 < 시작일이면 날짜검증필요로 판정하며 정상완료에 포함하지 않는다', () => {
    const ticket = createTicket({
      inspectionDate: '2025-12-01',
      planStartDate: '2026-01-20',
      planEndDate: '2026-03-31',
    });

    const result = determineSbfStatus(ticket);

    expect(result.sbfAnalysisStatus).toBe('날짜검증필요');
    expect(result.isValidCompletion).toBe(false);
  });

  it('제외 상태에서 점검일이 있으면 경고를 생성한다', () => {
    const ticket = createTicket({
      originalStatus: '제외',
      inspectionDate: '2026-02-15',
    });

    const result = determineSbfStatus(ticket);

    expect(result.sbfAnalysisStatus).toBe('제외');
    const warning = result.warnings.find(w => w.type === 'excluded_with_inspection');
    expect(warning).toBeDefined();
  });
});

// ===== 6. 경고 탐지 =====

describe('6. 경고 탐지', () => {
  it('단계 역전을 탐지한다 (선행 미완료 + 후행 완료)', () => {
    const tickets: SbfTicket[] = [
      createSbfTicket({
        jiraKey: 'T-1',
        sbfAnalysisStatus: '대기',
        milestone: { category: '업무Flow', standardName: 'Flow 초안', rawText: '', order: 500, matched: true },
      }),
      createSbfTicket({
        jiraKey: 'T-2',
        sbfAnalysisStatus: '최종완료',
        isValidCompletion: true,
        milestone: { category: '업무Flow', standardName: 'Flow 상세보완', rawText: '', order: 700, matched: true },
      }),
    ];

    const group = createTestGroup(tickets);
    computeTaskIdStatus(group);

    const reversal = group.warnings.find(w => w.type === 'milestone_reversal');
    expect(reversal).toBeDefined();
  });

  it('점검일 있는데 SKT/B 담당자 미지정이면 경고를 생성한다', () => {
    const ticket = createTicket({
      inspectionDate: '2026-02-15',
      planStartDate: '2026-01-20',
      sktbAssignee: '미지정',
    });

    const result = determineSbfStatus(ticket);

    const warning = result.warnings.find(w => w.type === 'completion_no_assignee');
    expect(warning).toBeDefined();
  });

  it('점검일 > 종료일이어도 정상 완료로 판정한다 (점검 지연 경고 삭제됨)', () => {
    const ticket = createTicket({
      inspectionDate: '2026-04-10',
      planStartDate: '2026-01-20',
      planEndDate: '2026-03-31',
    });

    const result = determineSbfStatus(ticket);

    expect(result.sbfAnalysisStatus).toBe('최종완료');
    expect(result.isValidCompletion).toBe(true);
    // inspection_after_end 경고는 삭제됨 (계획종료일과 점검일은 별개 개념)
    const warning = result.warnings.find(w => w.type === 'inspection_after_end');
    expect(warning).toBeUndefined();
  });

  it('다중 Track이 존재하면 multi_track 경고를 생성한다', () => {
    const tickets = [
      createTicket({ jiraKey: 'KEY-1', sbfTaskId: 'B1002', track: 'Track#1' }),
      createTicket({ jiraKey: 'KEY-2', sbfTaskId: 'B1002', track: 'Track#2' }),
    ];

    const groups = aggregateByTaskId(tickets);
    const group = groups.find(g => g.taskId === 'B1002')!;

    const multiTrack = group.warnings.find(w => w.type === 'multi_track');
    expect(multiTrack).toBeDefined();
  });
});

// ===== 7. 완료율 계산 =====

describe('7. 완료율 계산', () => {
  it('정상 완료율: completed / (valid - excluded - 날짜검증필요)', () => {
    const tickets: SbfTicket[] = [
      createSbfTicket({ jiraKey: 'T-1', sbfAnalysisStatus: '최종완료', isValidCompletion: true }),
      createSbfTicket({ jiraKey: 'T-2', sbfAnalysisStatus: '최종완료', isValidCompletion: true }),
      createSbfTicket({ jiraKey: 'T-3', sbfAnalysisStatus: '진행중' }),
      createSbfTicket({ jiraKey: 'T-4', sbfAnalysisStatus: '제외' }),
      createSbfTicket({ jiraKey: 'T-5', sbfAnalysisStatus: '날짜검증필요' }),
    ];

    const group = createTestGroup(tickets, {
      validCount: 5,
      completedCount: 2,
      excludedCount: 1,
    });

    // denominator = 5 - 1(excluded) - 1(날짜검증필요) = 3
    // numerator = 2 → 2/3 = 0.67
    const rate = computeCompletionRate(group);
    expect(rate).toBe(0.67);
  });

  it('분모가 0일 때 0을 반환한다', () => {
    const tickets: SbfTicket[] = [
      createSbfTicket({ jiraKey: 'T-1', sbfAnalysisStatus: '제외' }),
    ];

    const group = createTestGroup(tickets, {
      validCount: 1,
      completedCount: 0,
      excludedCount: 1,
    });

    const rate = computeCompletionRate(group);
    expect(rate).toBe(0);
  });
});

// ===== 8. ID 유형 분류 =====

describe('8. ID 유형 분류', () => {
  it("'B1002'는 SBF_DETAIL_ID로 분류된다", () => {
    expect(classifyIdType('B1002')).toBe('SBF_DETAIL_ID');
  });

  it("'RM-BP-P001'는 UPPER_PLANNING_ID로 분류된다", () => {
    expect(classifyIdType('RM-BP-P001')).toBe('UPPER_PLANNING_ID');
  });

  it("빈 문자열은 MISSING_ID로 분류된다", () => {
    expect(classifyIdType('')).toBe('MISSING_ID');
  });

  it("'BA074'는 SBF_DETAIL_ID로 분류된다", () => {
    expect(classifyIdType('BA074')).toBe('SBF_DETAIL_ID');
  });

  it("'XYZ-123'는 UNKNOWN_ID로 분류된다", () => {
    expect(classifyIdType('XYZ-123')).toBe('UNKNOWN_ID');
  });
});

// ===== 9. Milestone 파싱 통합 =====

describe('9. Milestone 파싱 통합', () => {
  it('업무 Flow 상세 요약을 올바르게 파싱한다', () => {
    const summary = '[1.1.3.1.2]-[업무 Flow]-[업무Flow 상세 작성]-[결제]';
    const result = parseMilestone(summary, '상세설계', '업무 Flow');

    expect(result.standardName).toBe('Flow 상세');
    expect(result.category).toBe('업무Flow');
    expect(result.matched).toBe(true);
  });

  it('SB v1.0 요약을 올바르게 파싱한다', () => {
    const summary = '[1.1.3.11.3]-[SB 작업]-[스토리보드 작성 v1.0(최종)]-[결제]';
    const result = parseMilestone(summary, '상세설계', 'SB 작업');

    expect(result.standardName).toBe('SB v1.0');
    expect(result.category).toBe('SB작업');
    expect(result.matched).toBe(true);
  });

  it('parseBracketSections으로 대괄호 구간을 정확히 추출한다', () => {
    const summary = '[1.1.3.1.2]-[업무 Flow]-[업무Flow 초안 작성]-[결제 처리]';
    const sections = parseBracketSections(summary);

    expect(sections).toEqual(['1.1.3.1.2', '업무 Flow', '업무Flow 초안 작성', '결제 처리']);
  });

  it('Flow 초안 요약을 올바르게 파싱한다', () => {
    const summary = '[1.1.3.1.5]-[업무 Flow]-[업무Flow 초안 작성]-[주문]';
    const result = parseMilestone(summary, '상세설계', '업무 Flow');

    expect(result.standardName).toBe('Flow 초안');
    expect(result.matched).toBe(true);
  });

  it('SB v0.8 요약을 올바르게 파싱한다', () => {
    const summary = '[1.1.3.11.2]-[SB 작업]-[스토리보드 작성 v0.8(본안)]-[결제]';
    const result = parseMilestone(summary, '상세설계', 'SB 작업');

    expect(result.standardName).toBe('SB v0.8');
    expect(result.matched).toBe(true);
  });

  it('매칭 불가 시 기타로 분류하되 원본을 보존한다', () => {
    const summary = '[1.1.3.1.2]-[업무 Flow]-[알 수 없는 단계]-[결제]';
    const result = parseMilestone(summary, '상세설계', '업무 Flow');

    expect(result.standardName).toBe('기타');
    expect(result.matched).toBe(false);
    expect(result.rawText).toContain('알 수 없는 단계');
  });
});

// ===== 10. 기존 기능 회귀 없음 (간단 확인) =====

describe('10. 기존 기능 회귀 확인', () => {
  it('기존 classifier가 정상 동작한다 (상위기획)', () => {
    const result = classifyTaskType('[1.1.1.2.3]-[상위기획]-[요구사항 정의]-[결제]');
    expect(result.taskType).toBe('상위기획');
  });

  it('기존 classifier가 정상 동작한다 (기타 상세설계)', () => {
    const result = classifyTaskType('[1.1.3.5.1]-[기타]-[작업]-[결제]');
    expect(result.taskType).toBe('상세설계');
    expect(result.detailSubType).toBe('기타 상세설계');
  });

  it('determineSbfStatus는 일정 미지정을 올바르게 판정한다', () => {
    const ticket = createTicket({
      planStartDate: null,
      planEndDate: null,
      inspectionDate: null,
    });

    const result = determineSbfStatus(ticket);
    expect(result.sbfAnalysisStatus).toBe('일정미지정');
  });

  it('aggregateByTaskId는 빈 배열에 대해 빈 결과를 반환한다', () => {
    const groups = aggregateByTaskId([]);
    expect(groups).toHaveLength(0);
  });
});

