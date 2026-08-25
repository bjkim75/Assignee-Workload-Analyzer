import type { MilestoneResult, MilestoneCategory, MilestoneDefinition } from './types';
import type { TaskMainType, DetailSubType } from '../types';
import {
  UPPER_PLANNING_MILESTONES,
  WORKFLOW_MILESTONES,
  SB_WORK_MILESTONES,
} from './milestoneRules';

/**
 * 요약 문자열에서 대괄호로 구분된 구간을 파싱한다.
 *
 * 예: "[1.1.3.1.2]-[업무 Flow]-[초안 작성]-[결제 처리]"
 * → ['1.1.3.1.2', '업무 Flow', '초안 작성', '결제 처리']
 *
 * 규칙:
 * - 대괄호 내부 텍스트만 추출
 * - 빈 대괄호는 제외
 * - 대괄호 밖 텍스트(구분자 '-' 등)는 무시
 */
export function parseBracketSections(summary: string): string[] {
  const sections: string[] = [];
  const regex = /\[([^\]]*)\]/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(summary)) !== null) {
    const content = match[1].trim();
    if (content.length > 0) {
      sections.push(content);
    }
  }

  return sections;
}

/**
 * 요약에서 Milestone을 파싱하여 표준 MilestoneResult를 반환한다.
 *
 * 로직:
 * 1. 대괄호 구간 파싱
 * 2. 첫 번째 구간(계층 코드)은 스킵
 * 3. taskType / detailSubType에 따라 매칭할 Milestone 규칙 결정
 * 4. 나머지 구간에서 패턴 매칭 (긴 패턴 우선)
 * 5. 매칭 실패 시 '기타' + 원본 보존
 */
export function parseMilestone(
  summary: string,
  taskType: TaskMainType | null,
  detailSubType: DetailSubType | null
): MilestoneResult {
  const sections = parseBracketSections(summary);

  // 첫 번째 구간(계층 코드)을 제외한 나머지
  const contentSections = sections.slice(1);

  if (contentSections.length === 0) {
    return createUnmatchedResult('기타', summary);
  }

  // taskType/detailSubType에 따라 매칭할 Milestone 규칙 결정
  const rules = getMilestoneRules(taskType, detailSubType);

  // 패턴 매칭 (긴 패턴을 우선 매칭)
  const sortedRules = sortRulesByPatternLength(rules);

  // 나머지 구간들을 합쳐서 전체 텍스트도 만들어둠
  const joinedText = contentSections.join(' ');

  for (const rule of sortedRules) {
    for (const pattern of rule.sortedPatterns) {
      // 각 구간에서 패턴을 찾음
      for (const section of contentSections) {
        if (section.toLowerCase().includes(pattern.toLowerCase())) {
          return {
            category: rule.definition.category,
            standardName: rule.definition.standardName,
            rawText: joinedText,
            order: rule.definition.order,
            matched: true,
          };
        }
      }
    }
  }

  // 매칭 실패: '기타'로 분류하되 원본 보존
  const category = determineFallbackCategory(taskType, detailSubType);
  return createUnmatchedResult(category, joinedText);
}

// ===== Internal helpers =====

interface SortedRule {
  definition: MilestoneDefinition;
  /** 패턴을 길이 내림차순으로 정렬한 것 */
  sortedPatterns: string[];
}

/**
 * taskType/detailSubType에 따라 적용할 Milestone 규칙을 반환한다.
 */
function getMilestoneRules(
  taskType: TaskMainType | null,
  detailSubType: DetailSubType | null
): MilestoneDefinition[] {
  if (taskType === '상위기획') {
    return UPPER_PLANNING_MILESTONES;
  }

  if (taskType === '상세설계') {
    switch (detailSubType) {
      case '업무 Flow':
        return WORKFLOW_MILESTONES;
      case 'SB 작업':
        return SB_WORK_MILESTONES;
      default:
        // 기타 상세설계: 모든 상세설계 규칙 시도 (Flow + SB)
        return [...WORKFLOW_MILESTONES, ...SB_WORK_MILESTONES];
    }
  }

  // taskType null인 경우 전체 규칙으로 시도
  return [...UPPER_PLANNING_MILESTONES, ...WORKFLOW_MILESTONES, ...SB_WORK_MILESTONES];
}

/**
 * Milestone 규칙을 패턴 길이 기준 내림차순으로 정렬한다.
 * 가장 긴(구체적인) 패턴을 먼저 매칭하여 오매칭을 방지한다.
 */
function sortRulesByPatternLength(rules: MilestoneDefinition[]): SortedRule[] {
  // 각 rule 내 패턴을 길이 내림차순 정렬
  const sorted: SortedRule[] = rules.map(def => ({
    definition: def,
    sortedPatterns: [...def.matchPatterns].sort((a, b) => b.length - a.length),
  }));

  // 규칙 자체도 가장 긴 패턴 기준으로 내림차순 정렬
  sorted.sort((a, b) => {
    const aMax = a.sortedPatterns[0]?.length ?? 0;
    const bMax = b.sortedPatterns[0]?.length ?? 0;
    return bMax - aMax;
  });

  return sorted;
}

/**
 * 매칭 실패 시 fallback 카테고리를 결정한다.
 */
function determineFallbackCategory(
  taskType: TaskMainType | null,
  detailSubType: DetailSubType | null
): MilestoneCategory {
  if (taskType === '상위기획') return '상위기획';
  if (taskType === '상세설계') {
    if (detailSubType === '업무 Flow') return '업무Flow';
    if (detailSubType === 'SB 작업') return 'SB작업';
  }
  return '기타';
}

/**
 * 미분류 MilestoneResult를 생성한다.
 */
function createUnmatchedResult(category: MilestoneCategory, rawText: string): MilestoneResult {
  return {
    category,
    standardName: '기타',
    rawText,
    order: Infinity,
    matched: false,
  };
}
