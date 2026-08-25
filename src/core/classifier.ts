import type { TaskMainType, DetailSubType } from './types';

export interface ClassificationResult {
  taskType: TaskMainType | null;
  detailSubType: DetailSubType | null;
  excluded: boolean;
  excludeReason?: string;
}

/**
 * 요약(summary) 접두사 기반으로 업무 유형을 분류한다.
 *
 * 분류 규칙:
 * - [1.1.1] ~ [1.1.1.x.x...] → 상위기획
 * - [1.1.3] ~ [1.1.3.x.x...] → 상세설계
 *   - [1.1.3.11] ~ [1.1.3.11.x...] → SB 작업
 *   - [1.1.3.1] ~ [1.1.3.1.x...] → 업무 Flow (단, [1.1.3.11]이 아닌 경우)
 *   - 그 외 [1.1.3.x...] → 기타 상세설계
 *
 * 검사 우선순위:
 * 1. 상위기획 ([1.1.1 으로 시작)
 * 2. 상세설계 ([1.1.3 으로 시작)
 *    2-1. SB 작업 ([1.1.3.11 우선 검사)
 *    2-2. 업무 Flow ([1.1.3.1)
 *    2-3. 기타 상세설계
 * 3. 그 외 → excluded
 */
export function classifyTaskType(summary: string): ClassificationResult {
  const trimmed = summary.trim();

  // 1. 상위기획: [1.1.1] 또는 [1.1.1. 으로 시작
  if (trimmed.startsWith('[1.1.1]') || trimmed.startsWith('[1.1.1.')) {
    return { taskType: '상위기획', detailSubType: null, excluded: false };
  }

  // 2. 상세설계: [1.1.3] 또는 [1.1.3. 으로 시작
  if (trimmed.startsWith('[1.1.3]') || trimmed.startsWith('[1.1.3.')) {
    // 2-1. SB 작업: [1.1.3.11] 또는 [1.1.3.11. 으로 시작 (우선 검사)
    if (trimmed.startsWith('[1.1.3.11]') || trimmed.startsWith('[1.1.3.11.')) {
      return { taskType: '상세설계', detailSubType: 'SB 작업', excluded: false };
    }

    // 2-2. 업무 Flow: [1.1.3.1] 또는 [1.1.3.1. 으로 시작
    if (trimmed.startsWith('[1.1.3.1]') || trimmed.startsWith('[1.1.3.1.')) {
      return { taskType: '상세설계', detailSubType: '업무 Flow', excluded: false };
    }

    // 2-3. 기타 상세설계 (나머지 [1.1.3.x])
    return { taskType: '상세설계', detailSubType: '기타 상세설계', excluded: false };
  }

  // 3. 미해당 → 제외
  return {
    taskType: null,
    detailSubType: null,
    excluded: true,
    excludeReason: '상위기획/상세설계에 해당하지 않는 요약 접두사',
  };
}
