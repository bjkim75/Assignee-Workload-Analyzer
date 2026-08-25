# Design Document

## 개요

WBS Excel 파일을 클라이언트 측에서 파싱·분석하여 담당자별/월별/Track별 Jira Ticket 배분 및 완료 현황을 시각화하는 SPA(Single Page Application)이다. 모든 처리는 브라우저에서 수행되며 서버와의 통신은 없다.

## 기술 스택

| 영역 | 기술 |
|------|------|
| Framework | React 19 + TypeScript |
| Build | Vite 8 |
| Styling | Tailwind CSS 4 |
| Charts | Recharts |
| Data Table | TanStack Table |
| Excel Parse | SheetJS (xlsx) |
| Excel Export | ExcelJS |
| Deploy | Netlify (Static SPA) |
| Test | Vitest + fast-check |

## 아키텍처

### High-Level Architecture

```mermaid
graph TD
    subgraph Browser
        UI[UI Layer - React Components]
        SM[State Management - React Context]
        AGG[Aggregation Engine]
        CLS[Classification Engine]
        VAL[Validation Engine]
        PARSE[Parser Engine]
        EXP[Export Module]
        WW[Web Worker]
    end

    FILE[Excel File] --> WW
    WW --> PARSE
    PARSE --> VAL
    VAL --> CLS
    CLS --> AGG
    AGG --> SM
    SM --> UI
    SM --> EXP
    EXP --> OUTPUT[Excel/CSV File]
```

### Data Flow

```mermaid
flowchart LR
    A[Upload] --> B[Parse via Web Worker]
    B --> C[Validate Schema]
    C --> D[Filter Rows]
    D --> E[Normalize Fields]
    E --> F[Classify Task Types]
    F --> G[Determine Completion Status]
    G --> H[Allocate Monthly]
    H --> I[Store in Context]
    I --> J[Aggregate per View]
    J --> K[Render UI]
```

### Component Hierarchy

```mermaid
graph TD
    App --> FileUploader
    App --> TabNavigation
    App --> FilterPanel
    App --> ErrorBoundary

    TabNavigation --> SummaryView
    TabNavigation --> WBSAssigneeView
    TabNavigation --> SKTBAssigneeView
    TabNavigation --> TrackView
    TabNavigation --> DetailView
    TabNavigation --> DataQualityView

    SummaryView --> KPICard
    WBSAssigneeView --> CrosstabTable
    WBSAssigneeView --> StackedBarChart
    WBSAssigneeView --> TrackDistChart
    SKTBAssigneeView --> CrosstabTable
    SKTBAssigneeView --> CompletionTable
    TrackView --> TrackSummaryTable
    TrackView --> TrackChart
    DetailView --> DataTable
    DataQualityView --> WarningList
```

## 데이터 모델 (TypeScript Interfaces)

```typescript
// ===== 핵심 도메인 모델 =====

/** 업무 대분류 */
type TaskMainType = '상위기획' | '상세설계';

/** 상세설계 세부분류 */
type DetailSubType = '업무 Flow' | 'SB 작업' | '기타 상세설계';

/** 분석 상태 */
type AnalysisStatus = '최종완료' | string; // 원본 상태 그대로 또는 "최종완료"

/** 파싱된 개별 Ticket */
interface ParsedTicket {
  /** 내부 식별자 (행 번호 기반) 또는 Jira Key */
  id: string;
  /** Jira Key 존재 여부 */
  hasJiraKey: boolean;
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
  /** Track (WBS Level6, 빈값은 "미지정") */
  track: string;
  /** WBS Level7 */
  wbsLevel7: string;
  /** 원본 행 번호 (1-indexed, 헤더 제외) */
  originalRowNumber: number;
}

/** 월별 배분 레코드 */
interface MonthlyAllocation {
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
interface CompletionRecord {
  ticketId: string;
  /** 점검일 기준 월 (YYYY-MM) */
  completionMonth: string;
  sktbAssignee: string;
  taskType: TaskMainType;
  detailSubType: DetailSubType | null;
  track: string;
}

/** 데이터 품질 경고 */
interface DataQualityWarning {
  ticketId: string;
  rowNumber: number;
  type: 'missing_date' | 'invalid_date_range' | 'missing_assignee' |
        'missing_track' | 'unclassified_row' | 'completion_no_assignee' |
        'duplicate_suspect';
  message: string;
  field?: string;
}

/** 치명적 오류 */
interface CriticalError {
  type: 'invalid_format' | 'read_failure' | 'missing_sheet' | 'missing_columns';
  message: string;
  details?: string[];
}

// ===== 분석 결과 모델 =====

/** 전체 분석 결과 */
interface AnalysisResult {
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

/** 분석 메타데이터 */
interface AnalysisMetadata {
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

// ===== 필터 모델 =====

interface FilterState {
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
  wbsLevel7s: string[];
}

// ===== KPI 모델 =====

interface KPISummary {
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
```

## 모듈 구조 및 책임

### 디렉토리 구조

```
src/
├── main.tsx                    # 앱 진입점
├── App.tsx                     # 루트 컴포넌트
├── workers/
│   └── parser.worker.ts        # Web Worker: Excel 파싱
├── core/
│   ├── parser.ts               # Excel 파싱 로직
│   ├── validator.ts            # 스키마 검증 (시트, 컬럼)
│   ├── normalizer.ts           # 필드 정규화 (trim, 날짜, Y/N)
│   ├── classifier.ts           # 업무 유형 분류
│   ├── statusDeterminer.ts     # 상태 및 완료 판정
│   ├── monthlyAllocator.ts     # 월별 배분 계산
│   ├── aggregator.ts           # 뷰별 집계 로직
│   └── types.ts                # 공통 타입 정의
├── context/
│   ├── AnalysisContext.tsx      # 분석 결과 상태
│   └── FilterContext.tsx        # 필터 상태
├── hooks/
│   ├── useFileUpload.ts        # 파일 업로드 처리
│   ├── useAnalysis.ts          # 분석 파이프라인 실행
│   ├── useFilteredData.ts      # 필터 적용 데이터
│   └── useAggregation.ts      # 집계 데이터 계산
├── components/
│   ├── layout/
│   │   ├── TabNavigation.tsx    # 탭 네비게이션
│   │   └── FilterPanel.tsx      # 공통 필터 패널
│   ├── upload/
│   │   └── FileUploader.tsx     # 파일 업로드 UI
│   ├── views/
│   │   ├── SummaryView.tsx      # 요약 뷰
│   │   ├── WBSAssigneeView.tsx  # WBS 담당자 분석
│   │   ├── SKTBAssigneeView.tsx # SKT/B 담당자 분석
│   │   ├── TrackView.tsx        # Track 분석
│   │   ├── DetailView.tsx       # 상세 데이터 뷰
│   │   └── DataQualityView.tsx  # 데이터 품질 뷰
│   ├── charts/
│   │   ├── StackedBarChart.tsx  # Stacked Bar 차트
│   │   ├── GroupedBarChart.tsx  # Grouped Bar 차트
│   │   └── TrackDistChart.tsx   # Track 분포 차트
│   ├── tables/
│   │   ├── CrosstabTable.tsx    # 담당자×월 크로스탭
│   │   ├── DataTable.tsx        # 상세 데이터 테이블
│   │   └── CompletionTable.tsx  # 완료 현황 테이블
│   └── common/
│       ├── KPICard.tsx          # KPI 카드 컴포넌트
│       ├── ErrorMessage.tsx     # 오류 메시지 표시
│       └── LoadingSpinner.tsx   # 로딩 표시
├── export/
│   ├── excelExporter.ts        # Excel 다중 시트 내보내기
│   └── csvExporter.ts          # CSV 내보내기
└── utils/
    ├── dateUtils.ts            # 날짜 유틸리티
    ├── stringUtils.ts          # 문자열 유틸리티
    └── constants.ts            # 상수 정의 (필수 컬럼명 등)
```

### 모듈별 책임

| 모듈 | 책임 |
|------|------|
| `parser.ts` | SheetJS를 사용하여 Excel 바이너리 → JSON 변환. 특정 시트 로드 및 행 데이터 추출 |
| `validator.ts` | 시트 존재 여부, 필수 컬럼 존재 여부 검증. CriticalError 생성 |
| `normalizer.ts` | 문자열 trim, 빈값 → "미지정" 변환, 날짜 형식 정규화, Y/N 정규화 |
| `classifier.ts` | 요약 접두사 기반 TaskType/DetailSubType 분류 |
| `statusDeterminer.ts` | SKT/B점검일 기반 분석 상태 판정, 원본 상태 보존 |
| `monthlyAllocator.ts` | 날짜 범위 → 월 목록 계산, 배분 레코드 생성 |
| `aggregator.ts` | 필터 적용, 뷰별 집계 데이터 계산 (KPI, 크로스탭, Track 분포 등) |
| `export/` | 분석 결과를 Excel(다중 시트) 또는 CSV로 변환 및 다운로드 |
| `workers/` | 대용량 파일의 UI 블로킹 방지를 위한 Web Worker 래퍼 |

## State Management 전략

```mermaid
graph TD
    subgraph AnalysisContext
        AR[AnalysisResult]
        LOAD[Loading State]
        ERR[Error State]
    end

    subgraph FilterContext
        FS[FilterState]
        FD[Filtered Tickets]
        FA[Filtered Allocations]
        FC[Filtered Completions]
    end

    AR --> FilterContext
    FS --> FD
    FS --> FA
    FS --> FC

    FD --> Views
    FA --> Views
    FC --> Views
```

**전략**: React Context + `useMemo` 기반

- `AnalysisContext`: 파일 파싱 결과(전체 데이터)를 보관. 파일 업로드 시 1회 설정.
- `FilterContext`: 현재 필터 상태와 필터 적용된 파생 데이터를 보관. 필터 변경 시 `useMemo`로 재계산.
- 뷰별 집계는 각 뷰 컴포넌트 내부의 `useMemo`에서 필터된 데이터를 기반으로 계산.

이 구조는 Redux 등 외부 상태 라이브러리 없이 React 내장 기능만으로 충분하며, 단일 데이터 소스(업로드 파일)에서 파생되는 읽기 전용 분석 결과이므로 복잡한 상태 관리가 불필요하다.

## 핵심 알고리즘

### 업무 유형 분류 (classifier.ts)

```typescript
export function classifyTaskType(summary: string): {
  taskType: TaskMainType | null;
  detailSubType: DetailSubType | null;
  excluded: boolean;
  excludeReason?: string;
} {
  const trimmed = summary.trim();

  if (trimmed.startsWith('[1.1.1]')) {
    return { taskType: '상위기획', detailSubType: null, excluded: false };
  }

  if (trimmed.startsWith('[1.1.3]')) {
    // "[1.1.3.11]"을 "[1.1.3.1]"보다 먼저 검사
    if (trimmed.startsWith('[1.1.3.11]')) {
      return { taskType: '상세설계', detailSubType: 'SB 작업', excluded: false };
    }
    if (trimmed.startsWith('[1.1.3.1]')) {
      return { taskType: '상세설계', detailSubType: '업무 Flow', excluded: false };
    }
    return { taskType: '상세설계', detailSubType: '기타 상세설계', excluded: false };
  }

  return {
    taskType: null,
    detailSubType: null,
    excluded: true,
    excludeReason: '상위기획/상세설계에 해당하지 않는 요약 접두사',
  };
}
```

### 월별 배분 계산 (monthlyAllocator.ts)

```typescript
export function getMonthsInRange(startDate: string, endDate: string): string[] {
  const start = new Date(startDate);
  const end = new Date(endDate);

  if (end < start) {
    return []; // 오류 케이스 - 호출부에서 처리
  }

  const months: string[] = [];
  const current = new Date(start.getFullYear(), start.getMonth(), 1);
  const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);

  while (current <= endMonth) {
    const year = current.getFullYear();
    const month = String(current.getMonth() + 1).padStart(2, '0');
    months.push(`${year}-${month}`);
    current.setMonth(current.getMonth() + 1);
  }

  return months;
}
```

### 완료 상태 판정 (statusDeterminer.ts)

```typescript
export function determineStatus(
  originalStatus: string,
  inspectionDate: string | null
): { analysisStatus: string; isCompleted: boolean } {
  if (inspectionDate !== null) {
    return { analysisStatus: '최종완료', isCompleted: true };
  }
  return { analysisStatus: originalStatus, isCompleted: false };
}
```

## Web Worker 통합

```typescript
// workers/parser.worker.ts
self.onmessage = async (event: MessageEvent<ArrayBuffer>) => {
  try {
    const buffer = event.data;
    // 1. Parse Excel
    self.postMessage({ type: 'progress', stage: 'parsing', percent: 10 });
    const rawData = parseExcel(buffer);

    // 2. Validate
    self.postMessage({ type: 'progress', stage: 'validating', percent: 30 });
    const validation = validateSchema(rawData);
    if (validation.error) {
      self.postMessage({ type: 'error', error: validation.error });
      return;
    }

    // 3. Process pipeline
    self.postMessage({ type: 'progress', stage: 'processing', percent: 50 });
    const result = processPipeline(rawData.rows);

    self.postMessage({ type: 'progress', stage: 'complete', percent: 100 });
    self.postMessage({ type: 'result', data: result });
  } catch (error) {
    self.postMessage({ type: 'error', error: { type: 'read_failure', message: String(error) } });
  }
};
```

**처리 파이프라인**:
1. `parseExcel`: ArrayBuffer → 시트 데이터 (SheetJS)
2. `validateSchema`: 시트 존재, 필수 컬럼 확인
3. `filterTargetRows`: 진척집계대상 Y 행 필터링
4. `normalizeFields`: trim, 날짜 정규화, 빈값 처리
5. `classifyTasks`: 업무 유형 분류
6. `determineStatuses`: 완료 상태 판정
7. `allocateMonthly`: 월별 배분 계산
8. 최종 `AnalysisResult` 조립

## 오류 처리 전략

### Error 분류 체계

| 구분 | 오류 유형 | 처리 방식 |
|------|----------|-----------|
| Critical | 파일 형식 오류 | 분석 중단, 사용자에게 오류 메시지 표시 |
| Critical | 파일 읽기 실패 | 분석 중단, 재업로드 유도 |
| Critical | 시트 누락 | 분석 중단, 시트명 안내 |
| Critical | 필수 컬럼 누락 | 분석 중단, 누락 컬럼명 목록 표시 |
| Warning | 날짜 형식 오류 | 해당 행 배분 제외, 경고 표시 |
| Warning | 담당자 미기입 | "미지정"으로 처리, 경고 표시 |
| Warning | 종료일 < 시작일 | 해당 행 배분 제외, 오류 데이터로 분류 |
| Warning | 분류 불가 행 | 제외 처리, 제외 사유 기록 |
| Warning | 점검일 有 + 담당자 無 | 완료 집계 포함, 경고 표시 |

### Error Boundary

React Error Boundary를 최상위에 배치하여 런타임 오류 시 전체 앱 크래시 방지 및 복구 UI 제공.

## 성능 최적화 전략

1. **Web Worker**: Excel 파싱 및 데이터 처리를 별도 스레드에서 수행하여 UI 블로킹 방지
2. **useMemo**: 필터 변경 시 관련 집계만 재계산 (의존성 기반 memoization)
3. **Virtualization**: TanStack Table의 가상 스크롤로 대량 행 렌더링 최적화
4. **Lazy Loading**: 탭 전환 시 해당 뷰만 렌더링 (React.lazy)
5. **Progress Indicator**: 파일 처리 중 단계별 진행률 표시로 UX 개선

## 내보내기 모듈

```typescript
// export/excelExporter.ts
interface ExportConfig {
  fileName: string;
  sheets: ExportSheet[];
  filterState: FilterState;
}

interface ExportSheet {
  name: string;
  data: Record<string, unknown>[];
  columns: { header: string; key: string; width?: number }[];
}

export async function exportToExcel(config: ExportConfig): Promise<void> {
  // ExcelJS를 사용하여 다중 시트 Excel 생성
  // 필터 상태가 적용된 데이터만 포함
}
```

내보내기 대상 시트:
- 요약 (KPI)
- WBS 담당자 월별 배분
- SKT/B 담당자 월별 배분
- SKT/B 완료 월별 현황
- Track 분석
- 상세 데이터 (필터 적용)
- 제외/오류 데이터

## 모듈 간 인터페이스

```typescript
// core/parser.ts
export function parseExcelBuffer(buffer: ArrayBuffer): {
  sheetNames: string[];
  targetSheet: { headers: string[]; rows: Record<string, unknown>[] } | null;
};

// core/validator.ts
export function validateSchema(
  parsed: ReturnType<typeof parseExcelBuffer>
): { valid: true; headers: string[]; rows: Record<string, unknown>[] }
 | { valid: false; error: CriticalError };

// core/normalizer.ts
export function normalizeRow(
  row: Record<string, unknown>,
  headers: string[]
): NormalizedRow;

// core/classifier.ts
export function classifyTaskType(summary: string): ClassificationResult;

// core/statusDeterminer.ts
export function determineStatus(
  originalStatus: string,
  inspectionDate: string | null
): StatusResult;

// core/monthlyAllocator.ts
export function allocateMonthly(ticket: ParsedTicket): {
  allocations: MonthlyAllocation[];
  warnings: DataQualityWarning[];
};

// core/aggregator.ts
export function computeKPI(tickets: ParsedTicket[], metadata: AnalysisMetadata): KPISummary;
export function computeCrosstab(
  allocations: MonthlyAllocation[],
  groupBy: 'wbs' | 'sktb'
): CrosstabData;
export function computeTrackDistribution(tickets: ParsedTicket[]): TrackDistribution;
export function computeCompletionByMonth(records: CompletionRecord[]): CompletionByMonth;
```

## Correctness Properties

*Property는 시스템의 모든 유효한 실행에서 참이어야 하는 특성 또는 행동이다. 사람이 읽을 수 있는 명세와 기계가 검증 가능한 정확성 보장 사이의 다리 역할을 한다.*

### Property 1: 업무 유형 분류 정확성

*For any* 문자열 `summary`에 대해, 분류 함수는 다음을 보장한다:
- `"[1.1.1]"`로 시작하면 `상위기획`으로 분류
- `"[1.1.3.11]"`로 시작하면 `상세설계/SB 작업`으로 분류
- `"[1.1.3.1]"`로 시작하고 `"[1.1.3.11]"`로 시작하지 않으면 `상세설계/업무 Flow`로 분류
- `"[1.1.3]"`으로 시작하고 위 두 패턴에 해당하지 않으면 `상세설계/기타 상세설계`로 분류
- 위 어디에도 해당하지 않으면 `excluded = true`

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7**

### Property 2: 진척집계대상 필터링 정규화

*For any* 문자열 `value`에 대해, `value.trim().toLowerCase() === 'y'`인 경우에만 해당 행이 분석 대상에 포함되고, 그 외 모든 값(빈 문자열, null, 기타 문자)은 제외된다.

**Validates: Requirements 4.1, 4.2, 4.3**

### Property 3: 필수 컬럼 검증과 trim 매칭

*For any* 12개 필수 컬럼의 부분집합 `present`와 임의의 앞뒤 공백이 추가된 헤더 목록에 대해, validator는 trim 적용 후 정확히 누락된 컬럼 목록(`required - present`)을 반환한다.

**Validates: Requirements 2.4, 2.5, 3.1, 3.2**

### Property 4: 문자열 필드 정규화

*For any* 문자열 입력에 대해:
- normalizer는 앞뒤 공백을 제거한 결과를 반환하고
- 결과가 빈 문자열이면 "미지정"으로 대체한다

**Validates: Requirements 6.2, 6.3**

### Property 5: 날짜 정규화 라운드트립

*For any* 유효한 날짜 입력(Excel 시리얼 넘버 또는 다양한 문자열 형식)에 대해, 정규화 함수의 출력은 항상 `YYYY-MM-DD` 형식이며, 해당 날짜를 다시 정규화하면 동일한 결과를 반환한다(멱등성).

**Validates: Requirements 6.4, 22.1**

### Property 6: 완료 상태 판정과 원본 보존

*For any* Ticket에 대해:
- SKT/B점검일이 유효한 날짜이면 분석 상태는 `"최종완료"`이고 `isCompleted = true`
- SKT/B점검일이 null이거나 유효하지 않으면 분석 상태는 원본 상태와 동일하고 `isCompleted = false`
- 모든 경우에 `originalStatus` 필드는 입력과 동일하게 보존된다

**Validates: Requirements 7.1, 7.2, 7.3**

### Property 7: 월별 배분 정확성

*For any* 유효한 날짜 쌍 `(startDate, endDate)` (start ≤ end)에 대해, 배분되는 월 수는 `endDate의 월 - startDate의 월 + 1` (연도 차이 고려)과 정확히 일치하며, 시작월과 종료월이 모두 포함된다.

**Validates: Requirements 8.1, 8.3**

### Property 8: 유효하지 않은 날짜 범위 거부

*For any* 날짜 쌍에 대해:
- 종료일 < 시작일이면 배분 결과는 빈 배열이고 오류로 분류된다
- 시작일 또는 종료일이 null이면 배분에서 제외되고 Data_Quality_Warning이 생성된다

**Validates: Requirements 8.4, 8.5**

### Property 9: 월별 중복 집계 방지 (멱등성)

*For any* Ticket 목록에 대해, 동일 Ticket이 동일 담당자·동일 월·동일 조건에서 2회 이상 집계되지 않는다. 즉, 배분 함수를 동일 입력에 대해 두 번 적용해도 결과가 동일하다.

**Validates: Requirements 8.6**

### Property 10: 완료 건수는 점검일 월 기준 집계

*For any* 최종완료 Ticket에 대해, 완료 레코드의 `completionMonth`는 해당 Ticket의 SKT/B점검일이 속하는 월(`YYYY-MM`)과 정확히 일치한다(계획시작일/종료일과 무관).

**Validates: Requirements 8.7**

### Property 11: KPI 합계 불변량

*For any* 분석 결과에 대해:
- `analyzedTickets = upperPlanCount + detailDesignCount`
- `detailDesignCount = workflowCount + sbWorkCount + otherDetailCount`
- `targetYRows = analyzedTickets + excludedErrorCount`

**Validates: Requirements 10.1**

### Property 12: 필터 일관성

*For any* 필터 조건에 대해, 모든 뷰(요약 KPI, 차트, 테이블)에 표시되는 데이터는 동일한 필터가 적용된 동일한 데이터셋에서 파생되며, 각 뷰의 집계 합계는 상세 데이터 뷰의 행 수와 일치한다.

**Validates: Requirements 10.2, 15.4, 21.2**

### Property 13: 결정론적 분석 결과

*For any* 동일한 입력 파일과 동일한 필터 조건에 대해, 분석 파이프라인을 두 번 실행하면 완전히 동일한 결과를 생성한다(순서 포함).

**Validates: Requirements 21.1**

### Property 14: 내보내기 데이터 일치성

*For any* 필터가 적용된 상태에서, 내보내기 함수의 출력 데이터는 현재 화면에 표시되는 필터된 데이터와 정확히 동일한 레코드를 포함한다.

**Validates: Requirements 17.3**
