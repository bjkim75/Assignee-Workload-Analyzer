import type { ParsedTicket } from '../types';
import type {
  IdType,
  SbfTicket,
  TaskIdGroup,
  TaskIdWarning,
  ConnectionStatus,
  WarningType,
} from './types';
import { parseMilestone } from './milestoneParser';
import { ALL_MILESTONES } from './milestoneRules';
import { determineSbfStatus } from './sbfStatusDeterminer';
// getMilestoneOrder available from './milestoneRules' if needed for external consumers

/**
 * 업무 ID 문자열의 유형을 분류한다.
 *
 * - 'B' or 'b'로 시작하고 뒤에 숫자나 알파벳 → SBF_DETAIL_ID
 * - 'RM-BP'로 시작 (대소문자 무시) → UPPER_PLANNING_ID
 * - 빈 문자열 또는 '미지정' → MISSING_ID
 * - 그 외 → UNKNOWN_ID
 */
export function classifyIdType(taskId: string): IdType {
  const trimmed = taskId.trim();

  if (trimmed === '' || trimmed === '미지정') {
    return 'MISSING_ID';
  }

  if (/^[Bb][0-9a-zA-Z]/.test(trimmed)) {
    return 'SBF_DETAIL_ID';
  }

  if (/^rm-bp/i.test(trimmed)) {
    return 'UPPER_PLANNING_ID';
  }

  return 'UNKNOWN_ID';
}

/**
 * ParsedTicket을 SbfTicket으로 변환한다.
 * - Milestone 파싱 수행
 * - SBF 분석 상태 판정
 */
export function convertToSbfTicket(ticket: ParsedTicket): SbfTicket {
  const milestone = parseMilestone(ticket.summary, ticket.taskType, ticket.detailSubType);
  const statusResult = determineSbfStatus(ticket);

  return {
    ...ticket,
    milestone,
    sbfAnalysisStatus: statusResult.sbfAnalysisStatus,
    isValidCompletion: statusResult.isValidCompletion,
    delayDays: statusResult.delayDays,
    dataWarnings: statusResult.warnings,
  };
}

/**
 * ParsedTicket 배열을 sbfTaskId 기준으로 그룹핑하여 TaskIdGroup 배열을 반환한다.
 *
 * - jiraKey가 있는 ticket만 대상 (빈 키 제외)
 * - 동일 jiraKey는 중복으로 간주, 경고 생성
 */
export function aggregateByTaskId(tickets: ParsedTicket[]): TaskIdGroup[] {
  // jiraKey가 비어있지 않은 ticket만 필터링
  const validTickets = tickets.filter(t => t.jiraKey !== '');

  // sbfTaskId 기준 그룹핑
  const groupMap = new Map<string, ParsedTicket[]>();
  for (const ticket of validTickets) {
    const key = ticket.sbfTaskId;
    if (!groupMap.has(key)) {
      groupMap.set(key, []);
    }
    groupMap.get(key)!.push(ticket);
  }

  // 각 그룹을 TaskIdGroup으로 변환
  const groups: TaskIdGroup[] = [];
  for (const [taskId, groupTickets] of groupMap) {
    const group = buildTaskIdGroup(taskId, groupTickets);
    groups.push(group);
  }

  return groups;
}

/**
 * 그룹 내 ticket들로부터 TaskIdGroup을 구성한다.
 */
function buildTaskIdGroup(taskId: string, tickets: ParsedTicket[]): TaskIdGroup {
  const idType = classifyIdType(taskId);

  // 도메인: unique 도메인 수집
  const domains = [...new Set(tickets.map(t => t.sbfDomain).filter(d => d !== ''))];
  const domain = domains[0] ?? '';

  // Track 수집
  const tracks = [...new Set(tickets.map(t => t.track).filter(t => t !== '' && t !== '미지정'))];

  // SbfTicket 변환 (중복 jiraKey 제거 - 첫 번째를 유지)
  const seenKeys = new Set<string>();
  const warnings: TaskIdWarning[] = [];
  const sbfTickets: SbfTicket[] = [];

  for (const ticket of tickets) {
    if (seenKeys.has(ticket.jiraKey)) {
      warnings.push({
        type: 'duplicate_jira_key',
        severity: 'warning',
        message: `중복 Jira Key: ${ticket.jiraKey}`,
        jiraKey: ticket.jiraKey,
      });
      continue;
    }
    seenKeys.add(ticket.jiraKey);
    sbfTickets.push(convertToSbfTicket(ticket));
  }

  // 다중 Track 경고
  if (tracks.length > 1) {
    warnings.push({
      type: 'multi_track',
      severity: 'warning',
      message: `다중 Track 존재: ${tracks.join(', ')}`,
    });
  }



  // Ticket별 경고를 그룹 warnings에 합산
  for (const t of sbfTickets) {
    for (const w of t.dataWarnings) {
      warnings.push(w);
    }
  }

  // taskName 결정: 첫 번째 ticket의 wbsLevel7, 비어있으면 sbfTaskId
  const firstTicket = tickets[0];
  const taskName = firstTicket?.wbsLevel7?.trim()
    ? firstTicket.wbsLevel7.trim()
    : taskId;

  // 집계 계산
  const totalCount = sbfTickets.length;
  const validCount = totalCount; // validCount = totalCount (before exclusions)

  let completedCount = 0;
  let inProgressCount = 0;
  let waitingCount = 0;
  let futureCount = 0;
  let excludedCount = 0;
  let delayedCount = 0;
  let dataIssueCount = 0;

  for (const t of sbfTickets) {
    // completedCount: isValidCompletion === true
    if (t.isValidCompletion) {
      completedCount++;
    }

    // 상태별 집계
    switch (t.sbfAnalysisStatus) {
      case '진행중':
        inProgressCount++;
        break;
      case '대기':
        waitingCount++;
        break;
      case '향후계획':
        futureCount++;
        break;
      case '제외':
        excludedCount++;
        break;
    }

    // delayedCount: delayDays !== null && delayDays > 0
    if (t.delayDays !== null && t.delayDays > 0) {
      delayedCount++;
    }

    // dataIssueCount: dataWarnings.length > 0
    if (t.dataWarnings.length > 0) {
      dataIssueCount++;
    }
  }

  const group: TaskIdGroup = {
    taskId,
    taskName,
    idType,
    domain,
    tracks,
    tickets: sbfTickets,
    currentMilestone: null,
    lastCompletedMilestone: null,
    nextMilestone: null,
    totalCount,
    validCount,
    completedCount,
    inProgressCount,
    waitingCount,
    futureCount,
    excludedCount,
    delayedCount,
    dataIssueCount,
    completionRate: 0,
    connectionStatus: 'unlinked' as ConnectionStatus,
    connectionCandidates: [],
    warnings,
  };

  // Milestone 판정 및 완료율 계산
  computeTaskIdStatus(group);
  group.completionRate = computeCompletionRate(group);

  return group;
}

/**
 * 업무 ID 그룹의 현재 Milestone을 판정한다.
 *
 * 규칙:
 * 1. 유효 ticket: sbfAnalysisStatus가 '제외', '날짜검증필요', '일정미지정'이 아닌 것
 * 2. 진행중 Ticket이 있으면 → 가장 앞선(order가 낮은) 진행중의 milestone.standardName
 * 3. 진행중 없으면 → 마지막 완료(가장 높은 order) 이후의 첫 대기 → currentMilestone
 * 4. 모두 완료이면 → currentMilestone = '최종완료'
 * 5. 단계 역전 감지
 */
export function computeTaskIdStatus(group: TaskIdGroup): void {
  // 유효 ticket: 제외, 날짜검증필요, 일정미지정 제외
  const validTickets = group.tickets.filter(
    t =>
      t.sbfAnalysisStatus !== '제외' &&
      t.sbfAnalysisStatus !== '날짜검증필요' &&
      t.sbfAnalysisStatus !== '일정미지정'
  );

  if (validTickets.length === 0) {
    group.currentMilestone = null;
    group.lastCompletedMilestone = null;
    group.nextMilestone = null;
    return;
  }

  // Milestone order 기준 정렬
  const sortedTickets = [...validTickets].sort(
    (a, b) => a.milestone.order - b.milestone.order
  );

  // 진행중 ticket들
  const inProgressTickets = sortedTickets.filter(t => t.sbfAnalysisStatus === '진행중');

  // 완료된 ticket들
  const completedTickets = sortedTickets.filter(t => t.sbfAnalysisStatus === '최종완료');

  // 대기 ticket들
  const waitingTickets = sortedTickets.filter(t => t.sbfAnalysisStatus === '대기');

  // 마지막 완료 Milestone 결정
  if (completedTickets.length > 0) {
    const lastCompleted = completedTickets.reduce((max, t) =>
      t.milestone.order > max.milestone.order ? t : max
    );
    group.lastCompletedMilestone = lastCompleted.milestone.standardName;
  }

  // 규칙: 진행중이 있으면 가장 앞선 진행중 Milestone
  if (inProgressTickets.length > 0) {
    const earliest = inProgressTickets.reduce((min, t) =>
      t.milestone.order < min.milestone.order ? t : min
    );
    group.currentMilestone = earliest.milestone.standardName;

    // 다음 Milestone: 현재 Milestone order 다음 순서의 표준 Milestone
    group.nextMilestone = findNextMilestone(earliest.milestone.order);
  }
  // 진행중 없음: 마지막 완료 이후의 첫 대기 → currentMilestone
  else if (waitingTickets.length > 0) {
    const lastCompletedOrder = completedTickets.length > 0
      ? Math.max(...completedTickets.map(t => t.milestone.order))
      : -1;

    const afterLastCompleted = waitingTickets.filter(
      t => t.milestone.order > lastCompletedOrder
    );

    if (afterLastCompleted.length > 0) {
      const nextWaiting = afterLastCompleted.reduce((min, t) =>
        t.milestone.order < min.milestone.order ? t : min
      );
      group.currentMilestone = nextWaiting.milestone.standardName;
      group.nextMilestone = findNextMilestone(nextWaiting.milestone.order);
    } else {
      const firstWaiting = waitingTickets.reduce((min, t) =>
        t.milestone.order < min.milestone.order ? t : min
      );
      group.currentMilestone = firstWaiting.milestone.standardName;
      group.nextMilestone = findNextMilestone(firstWaiting.milestone.order);
    }
  }
  // 모두 완료
  else if (completedTickets.length === validTickets.length) {
    group.currentMilestone = '최종완료';
  }

  // 단계 역전 탐지
  detectMilestoneReversal(group, sortedTickets);
}

/**
 * 현재 Milestone order 다음의 표준 Milestone을 반환한다.
 */
function findNextMilestone(currentOrder: number): string | null {
  const next = ALL_MILESTONES
    .filter(m => m.order > currentOrder)
    .sort((a, b) => a.order - b.order)[0];
  return next?.standardName ?? null;
}

/**
 * 단계 역전을 탐지한다.
 * 선행(order가 낮은) ticket이 미완료인데,
 * 후행(order가 높은) ticket이 최종완료이면 경고를 추가한다.
 */
function detectMilestoneReversal(group: TaskIdGroup, sortedTickets: typeof group.tickets): void {
  const incompleteItems: { order: number; name: string }[] = [];
  const completedItems: { order: number; name: string }[] = [];

  for (const t of sortedTickets) {
    if (t.sbfAnalysisStatus !== '최종완료') {
      incompleteItems.push({ order: t.milestone.order, name: t.milestone.standardName });
    } else {
      completedItems.push({ order: t.milestone.order, name: t.milestone.standardName });
    }
  }

  // 선행 미완료(낮은 order)가 후행 완료(높은 order)보다 앞서면 역전
  for (const inc of incompleteItems) {
    for (const comp of completedItems) {
      if (inc.order < comp.order) {
        group.warnings.push({
          type: 'milestone_reversal',
          severity: 'warning',
          message: `단계 역전: "${inc.name}" 미완료, "${comp.name}" 최종완료`,
        });
        return; // 한 번만 추가
      }
    }
  }
}

/**
 * 정상 완료율을 계산한다.
 *
 * denominator = validCount - excludedCount - (sbfAnalysisStatus === '날짜검증필요' count)
 * numerator = completedCount (isValidCompletion === true)
 * 분모 <= 0이면 0 반환
 * Math.round((numerator / denominator) * 100) / 100
 */
export function computeCompletionRate(group: TaskIdGroup): number {
  const dateValidationCount = group.tickets.filter(
    t => t.sbfAnalysisStatus === '날짜검증필요'
  ).length;

  const denominator = group.validCount - group.excludedCount - dateValidationCount;

  if (denominator <= 0) {
    return 0;
  }

  return Math.round((group.completedCount / denominator) * 100) / 100;
}

/**
 * 전체 TaskIdGroup에서 동일 담당자(WBS/SKT/B)가 여러 업무ID의 ticket에 동시 할당된 경우를 탐지한다.
 * 계획시작일~계획종료일 기간이 겹치는 다른 업무ID의 ticket이 있으면 경고를 추가한다.
 */
export function detectAssigneeOverlaps(groups: TaskIdGroup[]): void {
  detectOverlapsForRole(groups, 'wbs');
  detectOverlapsForRole(groups, 'sktb');
}

function detectOverlapsForRole(groups: TaskIdGroup[], role: 'wbs' | 'sktb'): void {
  const roleLabel = role === 'wbs' ? 'WBS' : 'SKT/B';

  // 모든 ticket을 담당자별로 수집 (미지정 제외)
  const assigneeTickets = new Map<string, { taskId: string; ticket: SbfTicket }[]>();

  for (const group of groups) {
    for (const ticket of group.tickets) {
      const assignee = role === 'wbs' ? ticket.wbsAssignee : ticket.sktbAssignee;
      if (assignee === '미지정') continue;
      if (!ticket.planStartDate || !ticket.planEndDate) continue;
      if (ticket.sbfAnalysisStatus === '제외') continue;

      if (!assigneeTickets.has(assignee)) {
        assigneeTickets.set(assignee, []);
      }
      assigneeTickets.get(assignee)!.push({ taskId: group.taskId, ticket });
    }
  }

  // 각 담당자별로 다른 업무ID의 ticket간 기간 겹침 탐지
  for (const [assignee, items] of assigneeTickets) {
    if (items.length < 2) continue;

    const reportedPairs = new Set<string>();

    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        if (items[i].taskId === items[j].taskId) continue;

        const a = items[i].ticket;
        const b = items[j].ticket;

        // 기간 겹침 확인: A.start <= B.end && B.start <= A.end
        if (a.planStartDate! <= b.planEndDate! && b.planStartDate! <= a.planEndDate!) {
          const pairKey = [items[i].taskId, items[j].taskId].sort().join('|') + '|' + assignee + '|' + a.jiraKey + '|' + b.jiraKey;
          if (reportedPairs.has(pairKey)) continue;
          reportedPairs.add(pairKey);

          const groupA = groups.find(g => g.taskId === items[i].taskId);
          const groupB = groups.find(g => g.taskId === items[j].taskId);

          const isExact = a.planStartDate === b.planStartDate && a.planEndDate === b.planEndDate;
          const overlapType = isExact ? 'exact' : 'overlap';

          // For groupA: "other" is ticket B
          if (groupA) {
            const msgA = JSON.stringify({
              role: roleLabel,
              overlapType,
              assignee,
              otherTaskId: items[j].taskId,
              otherJiraKey: b.jiraKey,
              otherSummary: b.summary,
              otherStart: b.planStartDate,
              otherEnd: b.planEndDate,
            });
            if (!groupA.warnings.some(w => w.type === 'assignee_schedule_overlap' && w.message === msgA)) {
              groupA.warnings.push({
                type: 'assignee_schedule_overlap' as WarningType,
                severity: 'warning',
                message: msgA,
                jiraKey: b.jiraKey,
              });
            }
          }

          // For groupB: "other" is ticket A
          if (groupB) {
            const msgB = JSON.stringify({
              role: roleLabel,
              overlapType,
              assignee,
              otherTaskId: items[i].taskId,
              otherJiraKey: a.jiraKey,
              otherSummary: a.summary,
              otherStart: a.planStartDate,
              otherEnd: a.planEndDate,
            });
            if (!groupB.warnings.some(w => w.type === 'assignee_schedule_overlap' && w.message === msgB)) {
              groupB.warnings.push({
                type: 'assignee_schedule_overlap' as WarningType,
                severity: 'warning',
                message: msgB,
                jiraKey: a.jiraKey,
              });
            }
          }
        }
      }
    }
  }
}





