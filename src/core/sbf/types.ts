import type { ParsedTicket } from '../types';

// ===== ID 유형 =====
export type IdType = 'SBF_DETAIL_ID' | 'UPPER_PLANNING_ID' | 'UNKNOWN_ID' | 'MISSING_ID';

// ===== Milestone =====
export type MilestoneCategory = '상위기획' | '업무Flow' | 'SB작업' | '기타';

export interface MilestoneDefinition {
  category: MilestoneCategory;
  standardName: string;
  order: number;
  matchPatterns: string[];
}

export interface MilestoneResult {
  category: MilestoneCategory;
  standardName: string;
  rawText: string;
  order: number;
  matched: boolean;
}

// ===== SBF 분석 상태 =====
export type SbfAnalysisStatus =
  | '최종완료'
  | '진행중'
  | '대기'
  | '향후계획'
  | '제외'
  | '날짜검증필요'
  | '일정미지정';

// ===== 데이터 경고 =====
export type WarningType =
  | 'missing_task_id'
  | 'missing_wbs_assignee'
  | 'missing_sktb_assignee'
  | 'completion_no_assignee'
  | 'missing_start_date'
  | 'missing_end_date'
  | 'end_before_start'
  | 'inspection_before_start'
  | 'inspection_after_end'
  | 'milestone_reversal'
  | 'duplicate_jira_key'
  | 'multi_track'
  | 'multi_module'
  | 'unclassified_milestone'
  | 'unlinked_upper'
  | 'unlinked_detail'
  | 'excluded_with_inspection'
  | 'missing_jira_key'
  | 'date_validation_needed'
  | 'assignee_schedule_overlap';

export type WarningSeverity = 'critical' | 'warning';

export interface TaskIdWarning {
  type: WarningType;
  severity: WarningSeverity;
  message: string;
  ticketId?: string;
  jiraKey?: string;
}

// ===== SBF Ticket (ParsedTicket 확장) =====
export interface SbfTicket extends ParsedTicket {
  milestone: MilestoneResult;
  sbfAnalysisStatus: SbfAnalysisStatus;
  isValidCompletion: boolean;
  delayDays: number | null;
  dataWarnings: TaskIdWarning[];
}

// ===== 연결 모델 =====
export type ConnectionConfidence = 'confirmed' | 'likely' | 'candidate';
export type ConnectionStatus = 'confirmed' | 'likely' | 'candidate' | 'unlinked';

export interface ConnectionEvidence {
  type: 'domain_match' | 'name_match' | 'level7_match' | 'assignee_match' | 'similarity';
  field: string;
  sourceValue: string;
  targetValue: string;
  score: number;
}

export interface ConnectionCandidate {
  targetTaskId: string;
  confidence: ConnectionConfidence;
  evidence: ConnectionEvidence[];
}

// ===== 업무 ID 그룹 =====
export interface TaskIdGroup {
  taskId: string;
  taskName: string;
  idType: IdType;
  module: string;
  tracks: string[];
  tickets: SbfTicket[];

  // Milestone 판정
  currentMilestone: string | null;
  lastCompletedMilestone: string | null;
  nextMilestone: string | null;

  // 집계
  totalCount: number;
  validCount: number;
  completedCount: number;
  inProgressCount: number;
  waitingCount: number;
  futureCount: number;
  excludedCount: number;
  delayedCount: number;
  dataIssueCount: number;
  completionRate: number;

  // 연결
  connectionStatus: ConnectionStatus;
  connectionCandidates: ConnectionCandidate[];

  // 경고
  warnings: TaskIdWarning[];
}
