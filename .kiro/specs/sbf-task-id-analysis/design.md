# Design: SBF 업무 ID 분석

## 1. 아키텍처 개요

### 1.1 시스템 구성
- 기존 파이프라인 재사용: Excel → Parser → Validator → Normalizer → Classifier → StatusDeterminer
- 신규 파이프라인 추가: → MilestoneParser → TaskIdAggregator → ConnectionResolver → SbfAnalysisContext

### 1.2 데이터 흐름
1. 기존 파싱/정규화/분류 결과 (ParsedTicket[]) 재사용
2. 신규: '키' 컬럼 추가 → JiraKey를 ParsedTicket에 포함
3. Milestone 파싱: 요약에서 Milestone 추출
4. 업무 ID 집계: SBF_업무ID/명 기준 그룹핑
5. 연결 분석: 상위기획-상세설계 후보 탐색
6. 상태 판정: 업무 ID별 현재 Milestone, 완료율 등

## 2. 데이터 모델

### 2.1 확장 Ticket 모델 (SbfTicket)
ParsedTicket을 확장:
- jiraKey: string (키 컬럼)
- milestone: StandardMilestone
- milestoneRaw: string (원본 Milestone 문구)
- milestoneOrder: number (표준 순서 인덱스)
- sbfAnalysisStatus: SbfAnalysisStatus
- isValidCompletion: boolean
- delayDays: number | null
- dataWarnings: DataWarning[]

### 2.2 Milestone 모델
```typescript
type MilestoneCategory = '상위기획' | '업무Flow' | 'SB작업' | '기타';
type StandardMilestone = string; // 매핑된 표준 이름

interface MilestoneDefinition {
  category: MilestoneCategory;
  standardName: string;
  order: number;
  matchPatterns: string[]; // 요약에서 매칭할 패턴들
}
```

### 2.3 업무 ID 모델 (TaskIdGroup)
```typescript
interface TaskIdGroup {
  taskId: string;
  taskName: string;
  idType: 'SBF_DETAIL_ID' | 'UPPER_PLANNING_ID' | 'UNKNOWN_ID' | 'MISSING_ID';
  domain: string;
  tracks: string[];
  tickets: SbfTicket[];
  
  // 판정 결과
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
  connectionStatus: 'confirmed' | 'likely' | 'candidate' | 'unlinked';
  connectionCandidates: ConnectionCandidate[];
  
  // 경고
  warnings: TaskIdWarning[];
}
```

### 2.4 연결 모델
```typescript
interface ConnectionCandidate {
  targetTaskId: string;
  confidence: 'confirmed' | 'likely' | 'candidate';
  evidence: ConnectionEvidence[];
}

interface ConnectionEvidence {
  type: 'domain_match' | 'name_match' | 'level7_match' | 'assignee_match' | 'similarity';
  field: string;
  sourceValue: string;
  targetValue: string;
  score: number;
}
```

## 3. 핵심 모듈 설계

### 3.1 MilestoneParser (src/core/sbf/milestoneParser.ts)
- parseMilestone(summary: string, taskType: TaskMainType): MilestoneResult
- 요약의 대괄호 구간 파싱
- 패턴 매칭으로 표준 Milestone 결정
- 매핑 규칙은 상수 모듈에서 관리

### 3.2 MilestoneRules (src/core/sbf/milestoneRules.ts)
- UPPER_PLANNING_MILESTONES: MilestoneDefinition[]
- WORKFLOW_MILESTONES: MilestoneDefinition[]
- SB_WORK_MILESTONES: MilestoneDefinition[]
- getMilestoneOrder(milestone): number

### 3.3 TaskIdAggregator (src/core/sbf/taskIdAggregator.ts)
- aggregateByTaskId(tickets: SbfTicket[]): TaskIdGroup[]
- classifyIdType(taskId: string): IdType
- computeTaskIdStatus(group: TaskIdGroup): void
- computeCompletionRate(group: TaskIdGroup): number

### 3.4 SbfStatusDeterminer (src/core/sbf/sbfStatusDeterminer.ts)
- determineSbfStatus(ticket): SbfAnalysisStatus
- 기존 statusDeterminer 확장
- 날짜 검증, 지연 계산, 경고 생성
- 점검 지연(inspection_after_end) 경고 삭제 (계획종료일과 점검일은 별개 개념)

### 3.5 ConnectionResolver (src/core/sbf/connectionResolver.ts)
- findConnections(upperGroups, detailGroups): ConnectionResult[]
- 도메인, 업무명, Level7, 담당자, Track 비교
- 유사도 점수 계산
- MVP: 읽기 전용 (저장 기능 없음)

### 3.6 WarningDetector (src/core/sbf/warningDetector.ts)
- detectWarnings(group: TaskIdGroup): TaskIdWarning[]
- 19종 데이터 이상 탐지
- 심각도 분류

### 3.7 AssigneeOverlapDetector (taskIdAggregator.ts 내 함수)
- detectAssigneeOverlaps(groups): 전체 그룹 간 담당자 일정 겹침/중복 탐지
- detectOverlapsForRole(groups, role): WBS/SKT/B 각각 검사
- 일정 중복(exact): 시작일+종료일 동일
- 일정 겹침(overlap): 기간 부분 겹침
- 경고 메시지: JSON 메타데이터 형식 (role, overlapType, assignee, otherTaskId, otherJiraKey, otherSummary, otherStart, otherEnd)
- UI: 담당자별 그룹핑 표시, 현재 업무ID의 ticket 정보는 미표시 (상대 ticket만)
- 라디오 버튼: 전체/일정 겹침만/일정 중복만
- 일정 중복: 일정 미표시 / 일정 겹침: 상대 일정 표시

## 4. UI 컴포넌트 설계

### 4.1 SBFTaskIdView (src/components/views/SBFTaskIdView.tsx)
- 메인 뷰 컴포넌트
- 필터 + 목록 + 상세의 3단 구조
- 상태: selectedTaskId, 상세 영역 표시 모드

### 4.2 TaskIdListTable (내부 컴포넌트)
- @tanstack/react-table 사용
- 검색, 정렬
- 페이지네이션 미사용 (세로 스크롤로 전체 목록 표시)
- 헤더 고정 (sticky top-0)
- max-height 600px, overflow-auto
- 행 클릭으로 상세 선택

### 4.3 TaskIdDetailPanel (내부 컴포넌트)
- KPI 카드 영역
- 한 줄 상태 요약
- 탭 또는 섹션별 상세 (Milestone, 차트, 담당자, Ticket 목록)

### 4.4 MilestoneFlow (내부 컴포넌트)
- 단계별 흐름 표시
- 각 Milestone 노드에 상태/건수/담당자 표시
- 클릭으로 필터링

### 4.5 기존 컴포넌트 재사용
- KPICard: KPI 표시
- BarChart (recharts): 월별 분포
- Tooltip, Legend 등 recharts 공통
- FilterPanel: 필터 UI (확장)
- LoadingSpinner, ErrorMessage 등 공통 상태

## 5. 상태 관리

### 5.1 SbfAnalysisContext (신규)
- sbfTickets: SbfTicket[] (Milestone 포함)
- taskIdGroups: TaskIdGroup[]
- selectedTaskId: string | null
- sbfFilters: SbfFilterState (탭 전용 필터)

### 5.2 기존 Context와의 관계
- AnalysisContext: 원본 ParsedTicket[] 제공 (소스)
- FilterContext: SBF 탭에서는 사용하지 않음 (전체 데이터 대상)
- SbfAnalysisContext: SBF 전용 집계 결과 관리 (필터 미적용)

## 6. 기존 코드 재사용

### 6.1 완전 재사용 (수정 없음)
- parser.ts, validator.ts (단, '키' 컬럼 추가)
- normalizer.ts
- classifier.ts
- TabNavigation.tsx (탭 추가만)
- KPICard, LoadingSpinner, ErrorMessage
- Recharts 차트 패턴

### 6.2 확장 필요
- constants.ts: '키' 컬럼 추가
- types.ts: ParsedTicket에 jiraKey 필드 추가
- normalizer.ts: normalizeRow에 키 컬럼 매핑 추가
- FilterPanel.tsx: 신규 필터 옵션 (탭별 조건부)
- App.tsx: 신규 탭 등록

### 6.3 신규 구현
- src/core/sbf/ 디렉토리 전체
- src/context/SbfAnalysisContext.tsx
- src/components/views/SBFTaskIdView.tsx 및 하위 컴포넌트
- src/hooks/useSbfAnalysis.ts

## 7. 구현 순서 (권장)

### Phase 1: 기반 구조 (MVP 핵심)
1. '키' 컬럼 추가 및 기존 모델 확장
2. Milestone 파싱 모듈
3. 업무 ID 집계 모듈
4. 기본 상태 판정

### Phase 2: UI 기본 (MVP)
5. 탭 등록 및 빈 뷰
6. 업무 ID 목록 테이블
7. 기본 상세 화면 (KPI + Ticket 목록)
8. Milestone 흐름도

### Phase 3: 분석 강화
9. 월별 차트
10. 담당자별 분석
11. 위험/경고 탐지
12. 연결 분석 (후보 표시)

### Phase 4: 완성도
13. 필터 연동
14. 상호 필터링
15. 성능 최적화
16. 테스트

## 8. Open Questions (설계 관점)

1. SbfAnalysisContext를 별도로 둘지, 기존 AnalysisContext를 확장할지
2. 업무 ID 목록과 상세를 같은 페이지에 둘지, 목록 선택 시 페이지 전환할지
3. Milestone 흐름도의 시각화 방식 (타임라인 vs 스텝퍼 vs 간트)
4. 대용량 업무 ID (100개+)에서의 목록 렌더링 전략
5. 연결 후보 탐색의 실행 시점 (로딩 시 vs 상세 조회 시)
