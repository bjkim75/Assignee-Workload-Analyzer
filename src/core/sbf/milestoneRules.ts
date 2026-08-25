import type { MilestoneDefinition, MilestoneCategory } from './types';

/** 상위기획 Milestone 정의 (순서대로) */
export const UPPER_PLANNING_MILESTONES: MilestoneDefinition[] = [
  {
    category: '상위기획',
    standardName: '분석',
    order: 100,
    matchPatterns: ['분석'],
  },
  {
    category: '상위기획',
    standardName: '요구사항 정의',
    order: 200,
    matchPatterns: ['요구사항 정의', '요구사항정의'],
  },
  {
    category: '상위기획',
    standardName: '요구사항 정의서 작성',
    order: 300,
    matchPatterns: ['요구사항 정의서 작성', '요구사항정의서 작성'],
  },
  {
    category: '상위기획',
    standardName: '요구사항 정의서 리뷰',
    order: 400,
    matchPatterns: ['요구사항 정의서 리뷰', '요구사항정의서 리뷰'],
  },
];

/** 업무 Flow Milestone 정의 (순서대로) */
export const WORKFLOW_MILESTONES: MilestoneDefinition[] = [
  {
    category: '업무Flow',
    standardName: 'Flow 초안',
    order: 500,
    matchPatterns: ['업무Flow 초안', '업무 Flow 초안', '업무flow 초안', '초안 작성'],
  },
  {
    category: '업무Flow',
    standardName: 'Flow 상세',
    order: 600,
    matchPatterns: ['업무Flow 상세 작성', '업무 Flow 상세 작성', '업무flow 상세', '상세 작성'],
  },
  {
    category: '업무Flow',
    standardName: 'Flow 상세보완',
    order: 700,
    matchPatterns: ['업무Flow 상세보완 작성', '업무 Flow 상세보완 작성', '업무Flow 상세보완', '업무 Flow 상세보완', '상세보완'],
  },
  {
    category: '업무Flow',
    standardName: 'Flow Revise',
    order: 800,
    matchPatterns: ['업무Flow Revise', '업무 Flow Revise', 'Flow Revise', 'flow revise'],
  },
];

/** SB 작업 Milestone 정의 (순서대로) */
export const SB_WORK_MILESTONES: MilestoneDefinition[] = [
  {
    category: 'SB작업',
    standardName: 'SB v0.2',
    order: 900,
    matchPatterns: ['스토리보드 작성 v0.2', 'v0.2', '초안'],
  },
  {
    category: 'SB작업',
    standardName: 'SB v0.8',
    order: 1000,
    matchPatterns: ['스토리보드 작성 v0.8', 'v0.8', '본안'],
  },
  {
    category: 'SB작업',
    standardName: 'SB v1.0',
    order: 1100,
    matchPatterns: ['스토리보드 작성 v1.0', 'v1.0', '최종'],
  },
  {
    category: 'SB작업',
    standardName: 'Figma',
    order: 1200,
    matchPatterns: ['figma 디자인', 'Figma 디자인', 'figma'],
  },
  {
    category: 'SB작업',
    standardName: 'SB Revise',
    order: 1300,
    matchPatterns: ['스토리보드 Revise', 'SB Revise', 'sb revise'],
  },
  {
    category: 'SB작업',
    standardName: 'Figma Revise',
    order: 1400,
    matchPatterns: ['figma 디자인 Revise', 'Figma 디자인 Revise', 'figma Revise', 'Figma Revise'],
  },
];

/** 모든 Milestone 정의를 하나의 배열로 합침 */
export const ALL_MILESTONES: MilestoneDefinition[] = [
  ...UPPER_PLANNING_MILESTONES,
  ...WORKFLOW_MILESTONES,
  ...SB_WORK_MILESTONES,
];

/**
 * Milestone 표준명으로 순서(order)를 반환한다.
 * 찾을 수 없으면 Infinity를 반환한다.
 */
export function getMilestoneOrder(standardName: string): number {
  const found = ALL_MILESTONES.find(m => m.standardName === standardName);
  return found ? found.order : Infinity;
}

/**
 * 업무 대분류에 해당하는 Milestone 목록을 반환한다.
 */
export function getMilestonesForCategory(category: MilestoneCategory): MilestoneDefinition[] {
  return ALL_MILESTONES.filter(m => m.category === category);
}
