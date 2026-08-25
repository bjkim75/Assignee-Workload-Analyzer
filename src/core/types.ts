// ===== 핵심 도메인 모델 =====

/** 업무 대분류 */
export type TaskMainType = '상위기획' | '상세설계';

/** 상세설계 세부분류 */
export type DetailSubType = '업무 Flow' | 'SB 작업' | '기타 상세설계';

/** 분석 상태 */
export type AnalysisStatus = '최종완료' | string;

/** 파싱된 개별 Ticket */
export interface ParsedTicket {
  /** 내부 식별자 (행 번호 기반) 또는 Jira Key */
  id: string;
  /** Jira Key 존재 여부 (요약에서 regex 추출) */
  hasJiraKey: boolean;
  /** Jira Key 원본 값 ('키' 컬럼, 빈 값이면 '') */
  jiraKey: string;
  /** 요약 원본 값 */
  summary: string;
  /** 업무 대분류 (null이면 분류 불가) */
  taskType: TaskMainType | null;
  /** 상세설계 세부분류 (상세설계일 때만) */
  detailSubType: DetailSubType | null;
  /** 원본 상태 값 */
  originalStatus: string;
  /** 분석 상태 (SKT/B점검일 기반 판정) */
  analysisStatus: AnalysisStatus;
  /** 최종완료 여부 플래그 */
  isCompleted: boolean;
  /** 계획시작일 (YYYY-MM-DD 또는 null) */
  planStartDate: string | null;
  /** 계획종료일 (YYYY-MM-DD 또는 null) */
  planEndDate: string | null;
  /** SKT/B점검일 (YYYY-MM-DD 또는 null) */
  inspectionDate: string | null;
  /** WBS 담당자 (trim 적용, 빈값은 "미지정") */
  wbsAssignee: string;
  /** SKT/B 담당자 (trim 적용, 빈값은 "미지정") */
  sktbAssignee: string;
  /** SBF 도메인 */
  sbfDomain: string;
  /** SBF 업무ID/명 */
  sbfTaskId: string;
  /** Track (WBS Level6, 상세설계일 때만 유효. 상위기획은 "미지정") */
  track: string;
  /** 업무 설명 (상위기획일 때 WBS Level6 값 보존) */
  taskDescription: string;
  /** WBS Level7 */
  wbsLevel7: string;
  /** 원본 행 번호 (1-indexed, 헤더 제외) */
  originalRowNumber: number;
}

/** 월별 배분 레코드 */
export interface MonthlyAllocation {
  ticketId: string;
  /** YYYY-MM 형식 */
  month: string;
  assigneeType: 'wbs' | 'sktb';
  assigneeName: string;
  taskType: TaskMainType;
  detailSubType: DetailSubType | null;
  track: string;
}

/** 완료 집계 레코드 */
export interface CompletionRecord {
  ticketId: string;
  /** 점검일 기준 월 (YYYY-MM) */
  completionMonth: string;
  sktbAssignee: string;
  taskType: TaskMainType;
  detailSubType: DetailSubType | null;
  track: string;
}

/** 데이터 품질 경고 */
export interface DataQualityWarning {
  ticketId: string;
  rowNumber: number;
  type:
    | 'missing_date'
    | 'invalid_date_range'
    | 'missing_assignee'
    | 'missing_track'
    | 'unclassified_row'
    | 'completion_no_assignee'
    | 'duplicate_suspect';
  message: string;
  field?: string;
}

/** 치명적 오류 */
export interface CriticalError {
  type: 'invalid_format' | 'read_failure' | 'missing_sheet' | 'missing_columns';
  message: string;
  details?: string[];
}

// ===== 분석 결과 모델 =====

/** 분석 메타데이터 */
export interface AnalysisMetadata {
  /** 전체 로드 행수 */
  totalRows: number;
  /** 진척집계대상 Y 행수 */
  targetRows: number;
  /** 분석 대상 Ticket수 (분류 성공) */
  analyzedTickets: number;
  /** 제외된 행수 */
  excludedRows: number;
  /** 분석 가능 월 범위 */
  monthRange: { start: string; end: string };
  /** 파일명 */
  fileName: string;
}

/** 전체 분석 결과 */
export interface AnalysisResult {
  /** 파싱된 전체 Ticket 목록 */
  tickets: ParsedTicket[];
  /** 월별 배분 데이터 */
  monthlyAllocations: MonthlyAllocation[];
  /** 완료 집계 데이터 */
  completionRecords: CompletionRecord[];
  /** 데이터 품질 경고 목록 */
  warnings: DataQualityWarning[];
  /** 메타데이터 */
  metadata: AnalysisMetadata;
}

// ===== 필터 모델 =====

export interface FilterState {
  year: number | null;
  months: string[]; // YYYY-MM 형식
  taskTypes: TaskMainType[];
  detailSubTypes: DetailSubType[];
  originalStatuses: string[];
  analysisStatuses: string[];
  wbsAssignees: string[];
  sktbAssignees: string[];
  sbfDomains: string[];
  tracks: string[];
  sbfTaskIds: string[];
  wbsLevel7s: string[];
}

// ===== KPI 모델 =====

export interface KPISummary {
  totalLoadedRows: number;
  targetYRows: number;
  analyzedTickets: number;
  upperPlanCount: number;
  detailDesignCount: number;
  workflowCount: number;
  sbWorkCount: number;
  otherDetailCount: number;
  completedCount: number;
  excludedErrorCount: number;
}


