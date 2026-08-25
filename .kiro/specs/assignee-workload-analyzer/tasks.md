# Implementation Plan: Assignee Workload Analyzer

## 개요

WBS Excel 파일을 클라이언트 측에서 파싱·분석하여 담당자별/월별/Track별 Jira Ticket 배분 및 완료 현황을 시각화하는 React SPA를 구축한다. 모든 처리는 브라우저에서 수행되며 서버 통신 없이 동작한다.

## Tasks

- [x] 1. 프로젝트 초기 설정 및 핵심 타입 정의
  - [x] 1.1 Vite + React + TypeScript 프로젝트 스캐폴딩
    - `npm create vite` 으로 React + TypeScript 템플릿 생성
    - 의존성 설치: `react`, `react-dom`, `recharts`, `@tanstack/react-table`, `xlsx`, `exceljs`, `file-saver`, `tailwindcss`
    - Dev 의존성: `vitest`, `fast-check`, `@types/react`, `@types/react-dom`, `@testing-library/react`, `jsdom`
    - Vite 설정 파일에 Web Worker 지원 구성
    - Tailwind CSS 4 설정 (`@tailwindcss/vite` 플러그인 적용)
    - `vitest.config.ts` 설정 (jsdom environment)
    - _Requirements: 19.1, 20.1_

  - [x] 1.2 핵심 타입 및 상수 정의 (`src/core/types.ts`, `src/utils/constants.ts`)
    - `ParsedTicket`, `MonthlyAllocation`, `CompletionRecord`, `DataQualityWarning`, `CriticalError`, `AnalysisResult`, `AnalysisMetadata`, `FilterState`, `KPISummary` 인터페이스 정의
    - `TaskMainType`, `DetailSubType`, `AnalysisStatus` 타입 정의
    - 필수 컬럼명 12개 상수 배열 정의
    - 시트명 상수 (`N NOVA T기획 WBS Structure`) 정의
    - _Requirements: 3.1, 3.2, 6.1_

- [x] 2. Parser 모듈 구현 (SheetJS + Web Worker)
  - [x] 2.1 Excel 파서 핵심 로직 구현 (`src/core/parser.ts`)
    - SheetJS를 사용하여 ArrayBuffer → JSON 변환 함수 구현
    - 특정 시트명으로 시트 로드 로직 구현
    - 행 데이터를 `Record<string, unknown>[]` 형태로 추출
    - 헤더 행 감지 및 추출 로직 구현
    - _Requirements: 1.2, 1.3, 2.2_

  - [x] 2.2 Web Worker 래퍼 구현 (`src/workers/parser.worker.ts`)
    - 메인 스레드 ↔ Worker 간 메시지 프로토콜 정의
    - 파싱 진행 상태(progress) 이벤트 발행
    - Error 핸들링 및 메인 스레드로 전파
    - _Requirements: 20.1, 20.2_

  - [x]* 2.3 Parser 모듈 단위 테스트 작성
    - 유효한 Excel 바이너리 파싱 검증
    - 시트명 기반 데이터 추출 검증
    - _Requirements: 23.1_

- [x] 3. Validator 모듈 구현
  - [x] 3.1 스키마 검증 로직 구현 (`src/core/validator.ts`)
    - 시트 존재 여부 검증 (시트명 정확 매칭)
    - 필수 컬럼 12개 존재 여부 검증 (trim 적용 후 비교)
    - 컬럼명 추측 금지 (정확한 이름만 매칭)
    - 누락 컬럼 목록 반환
    - 분석 대상 행 존재 여부 검증
    - `CriticalError` 객체 생성 및 반환
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6, 2.7, 3.1, 3.2_

  - [ ]* 3.2 Validator Property Test 작성
    - **Property 3: 필수 컬럼 검증과 trim 매칭**
    - **Validates: Requirements 2.4, 2.5, 3.1, 3.2**

  - [ ]* 3.3 Validator 단위 테스트 작성
    - 시트 누락 시 올바른 오류 메시지 반환 검증
    - 컬럼 일부 누락 시 누락 목록 반환 검증
    - 공백 포함 컬럼명 trim 후 매칭 검증
    - _Requirements: 23.2, 23.3_

- [x] 4. Normalizer 모듈 구현
  - [x] 4.1 필드 정규화 로직 구현 (`src/core/normalizer.ts`)
    - 문자열 trim 함수 (앞뒤 공백 제거)
    - 빈 문자열 → "미지정" 변환 로직
    - 날짜 정규화 함수 (Excel 시리얼 넘버, 다양한 문자열 → `YYYY-MM-DD`)
    - Y/N 정규화 함수 (trim + toLowerCase)
    - 행 단위 정규화 함수 (`normalizeRow`)
    - _Requirements: 4.1, 6.2, 6.3, 6.4, 6.5_

  - [ ]* 4.2 Normalizer Property Test 작성
    - **Property 4: 문자열 필드 정규화** - trim 후 빈값은 "미지정"
    - **Property 5: 날짜 정규화 라운드트립** - 멱등성 검증
    - **Validates: Requirements 6.2, 6.3, 6.4, 22.1**

- [x] 5. Classifier 모듈 구현
  - [x] 5.1 업무 유형 분류 로직 구현 (`src/core/classifier.ts`)
    - `[1.1.1]` 접두사 → 상위기획 분류
    - `[1.1.3.11]` 접두사 → 상세설계/SB 작업 분류 (우선 검사)
    - `[1.1.3.1]` 접두사 → 상세설계/업무 Flow 분류
    - `[1.1.3]` 접두사 (기타) → 상세설계/기타 상세설계 분류
    - 미해당 행 → excluded 처리 및 사유 기록
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7_

  - [ ]* 5.2 Classifier Property Test 작성
    - **Property 1: 업무 유형 분류 정확성**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7**

  - [ ]* 5.3 Classifier 단위 테스트 작성
    - `[1.1.3.11]`과 `[1.1.3.1]` 구분 검증
    - 경계 케이스 (빈 문자열, 공백만, 특수문자) 검증
    - _Requirements: 23.5_

- [x] 6. Status Determiner 및 Monthly Allocator 구현
  - [x] 6.1 완료 상태 판정 로직 구현 (`src/core/statusDeterminer.ts`)
    - SKT/B점검일 유효 시 분석 상태 "최종완료" 설정
    - SKT/B점검일 없으면 원본 상태 유지
    - 원본 상태 필드 보존
    - `isCompleted` 플래그 설정
    - _Requirements: 7.1, 7.2, 7.3, 7.4_

  - [ ]* 6.2 Status Determiner Property Test 작성
    - **Property 6: 완료 상태 판정과 원본 보존**
    - **Validates: Requirements 7.1, 7.2, 7.3**

  - [x] 6.3 월별 배분 계산 로직 구현 (`src/core/monthlyAllocator.ts`)
    - `getMonthsInRange(startDate, endDate)` 함수 구현
    - Ticket별 배분 레코드(`MonthlyAllocation`) 생성
    - 시작일=종료일 → 해당 월 1회 배분
    - 종료일 < 시작일 → 빈 배열 + 오류 분류
    - 날짜 누락 → 배분 제외 + `DataQualityWarning` 생성
    - 완료 건수는 SKT/B점검일 월 기준 `CompletionRecord` 생성
    - 동일 Ticket 중복 배분 방지
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_

  - [ ]* 6.4 Monthly Allocator Property Test 작성
    - **Property 7: 월별 배분 정확성** - 월 수 계산 검증
    - **Property 8: 유효하지 않은 날짜 범위 거부**
    - **Property 9: 월별 중복 집계 방지 (멱등성)**
    - **Property 10: 완료 건수는 점검일 월 기준 집계**
    - **Validates: Requirements 8.1, 8.3, 8.4, 8.5, 8.6, 8.7**

  - [ ]* 6.5 Monthly Allocator 단위 테스트 작성
    - 2026-01-20~2026-03-10 → 1월, 2월, 3월 배분 검증
    - 동일 시작/종료일 → 해당 월 1회 검증
    - 역전된 날짜 → 오류 처리 검증
    - _Requirements: 23.7, 23.8, 23.9_

- [x] 7. Checkpoint - 핵심 로직 검증
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Aggregator 및 State Management 구현
  - [x] 8.1 집계 로직 구현 (`src/core/aggregator.ts`)
    - `computeKPI` 함수: 전체 KPI 수치 계산
    - `computeCrosstab` 함수: 담당자×월 크로스탭 데이터 생성
    - `computeTrackDistribution` 함수: Track별 분포 계산
    - `computeCompletionByMonth` 함수: 월별 완료 건수 계산
    - 필터 적용 함수: `FilterState` 기반 데이터 필터링
    - _Requirements: 10.1, 10.2, 11.1~11.5, 12.1~12.6, 13.1~13.6_

  - [ ]* 8.2 KPI 합계 불변량 Property Test 작성
    - **Property 11: KPI 합계 불변량**
    - **Validates: Requirements 10.1**

  - [x] 8.3 AnalysisContext 구현 (`src/context/AnalysisContext.tsx`)
    - `AnalysisResult` 전역 상태 관리
    - 로딩/에러 상태 관리
    - 파일 업로드 시 결과 세팅 함수 제공
    - _Requirements: 21.1_

  - [x] 8.4 FilterContext 구현 (`src/context/FilterContext.tsx`)
    - `FilterState` 관리 및 초기화 함수
    - 필터 적용된 파생 데이터(`useMemo`) 계산
    - 필터 조건 변경 시 모든 뷰 동기 반영
    - _Requirements: 15.1, 15.2, 15.3, 15.4_

  - [ ]* 8.5 필터 일관성 Property Test 작성
    - **Property 12: 필터 일관성**
    - **Validates: Requirements 10.2, 15.4, 21.2**

- [x] 9. UI 레이아웃 및 파일 업로드 구현
  - [x] 9.1 App 루트 레이아웃 및 탭 네비게이션 구현
    - `App.tsx` 루트 컴포넌트 구성
    - `TabNavigation.tsx`: 요약, WBS 담당자 분석, SKT/B 담당자 분석, Track 분석, 상세 데이터, 데이터 품질 탭
    - ErrorBoundary 최상위 배치
    - React.lazy로 뷰 컴포넌트 지연 로딩
    - _Requirements: 18.1, 18.2_

  - [x] 9.2 파일 업로드 컴포넌트 구현 (`src/components/upload/FileUploader.tsx`)
    - .xlsx 파일 선택 UI (드래그앤드롭 + 버튼)
    - 파일 형식 검증 (.xlsx 이외 거부)
    - 업로드 시 Web Worker로 파싱 시작
    - 진행 상태 표시 (progress bar)
    - 오류 발생 시 ErrorMessage 표시
    - `useFileUpload` 훅 구현 (`src/hooks/useFileUpload.ts`)
    - `useAnalysis` 훅 구현 (`src/hooks/useAnalysis.ts`) - 파이프라인 실행 및 Context 연동
    - _Requirements: 1.1, 1.2, 2.1, 2.2, 20.2_

  - [x] 9.3 공통 필터 패널 구현 (`src/components/layout/FilterPanel.tsx`)
    - 다중 선택 필터: 분석 연도, 월/기간, 업무 대분류, 세부분류, 상태, 담당자, 도메인, Track, Level7
    - 동시 적용 및 전체 초기화 버튼
    - FilterContext 연동
    - _Requirements: 15.1, 15.2, 15.3, 15.4_

  - [x] 9.4 공통 컴포넌트 구현
    - `KPICard.tsx`: KPI 수치 표시 카드
    - `ErrorMessage.tsx`: Critical Error 및 경고 표시
    - `LoadingSpinner.tsx`: 로딩 상태 표시
    - _Requirements: 16.1, 20.2_

- [x] 10. Summary 뷰 구현
  - [x] 10.1 요약 뷰 구현 (`src/components/views/SummaryView.tsx`)
    - KPI 카드 배치: 전체 로드 행수, 진척집계대상 Y 행수, 분석 대상 Ticket수, 상위기획 건수, 상세설계 건수, 업무 Flow 건수, SB 작업 건수, 기타 상세설계 건수, 최종완료 건수, 제외/오류 건수
    - 필터 적용 시 KPI 수치 동적 업데이트
    - `useAggregation` 훅 구현 (`src/hooks/useAggregation.ts`)
    - _Requirements: 10.1, 10.2_

- [x] 11. WBS 담당자 분석 뷰 구현
  - [x] 11.1 WBS 담당자 분석 뷰 구현 (`src/components/views/WBSAssigneeView.tsx`)
    - 담당자×월 크로스탭 테이블 (`CrosstabTable.tsx`)
    - 상위기획/상세설계 분리 표시
    - 상세설계 세부분류별 건수 표시
    - 월별 전체 배분 건수 표시
    - Track 분포(건수 및 비율) 표시
    - "미지정" 건수 별도 표시
    - 상세 Ticket 목록 drill-down 기능
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8_

  - [x] 11.2 WBS 담당자 차트 구현
    - 월별 Stacked/Grouped Bar 차트 (`StackedBarChart.tsx`, `GroupedBarChart.tsx`)
    - Track별 Bar 차트 또는 비율 차트 (`TrackDistChart.tsx`)
    - Recharts 기반 구현
    - _Requirements: 11.9, 11.10_

- [x] 12. SKT/B 담당자 분석 뷰 구현
  - [x] 12.1 SKT/B 담당자 분석 뷰 구현 (`src/components/views/SKTBAssigneeView.tsx`)
    - 담당자×월 크로스탭 (상위기획/상세설계)
    - 상세설계 세부분류 건수 표시
    - 월별 전체 배분 건수 표시
    - Track 분포 표시
    - SKT/B점검일 기준 월별 최종완료 건수 (`CompletionTable.tsx`)
    - 배분 지표와 완료 지표 UI 분리
    - "미지정" 건수 별도 표시
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8_

- [x] 13. Track 분석 뷰 구현
  - [x] 13.1 Track 분석 뷰 구현 (`src/components/views/TrackView.tsx`)
    - Track별 전체 Ticket 건수
    - Track별 상위기획/상세설계 분포
    - Track별 세부분류(업무 Flow, SB 작업, 기타) 건수
    - Track별 WBS 담당자 분포
    - Track별 SKT/B 담당자 분포
    - Track별 월별 배분 추이
    - "미지정" Track 별도 표시
    - Track 차트 구현 (`TrackChart.tsx`)
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7_

- [x] 14. Checkpoint - UI 뷰 검증
  - Ensure all tests pass, ask the user if questions arise.

- [x] 15. 상세 데이터 뷰 및 데이터 품질 뷰 구현
  - [x] 15.1 상세 데이터 뷰 구현 (`src/components/views/DetailView.tsx`)
    - TanStack Table 기반 전체 데이터 테이블
    - 컬럼: ID, 요약, 업무 대분류, 세부분류, 원본 상태, 분석 상태, 계획시작일, 계획종료일, SKT/B점검일, WBS 담당자, SKT/B 담당자, SBF_도메인, SBF_업무ID/명, Track, WBS Level7
    - 각 컬럼 기준 정렬 기능
    - 텍스트 검색 기능 (글로벌 필터)
    - 페이지네이션 기능
    - Ticket ID를 기반으로 원본 행 추적 가능
    - 집계값과 원본 Ticket 건수 차이 설명 tooltip
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 14.1, 14.2, 14.3, 14.4_

  - [x] 15.2 데이터 품질 뷰 구현 (`src/components/views/DataQualityView.tsx`)
    - 제외된 행 목록 및 제외 사유 표시
    - Data_Quality_Warning 목록 (유형별 그룹핑)
    - 경고 유형: 날짜 오류, 담당자 미기입, Track 미기입, 분류 불가, 점검일有+담당자無, 중복 의심
    - _Requirements: 7.5, 16.1, 16.2, 16.3_

- [x] 16. Export 모듈 구현
  - [x] 16.1 Excel/CSV 내보내기 구현 (`src/export/excelExporter.ts`, `src/export/csvExporter.ts`)
    - ExcelJS를 사용한 다중 시트 Excel 내보내기
    - 내보내기 대상: 요약, WBS 담당자 월별 배분, SKT/B 담당자 월별 배분, SKT/B 완료 월별 현황, Track 분석, 필터 적용 상세 데이터, 제외/오류 데이터
    - CSV 단일 시트 내보내기
    - 필터 적용 상태 반영
    - 내보내기 버튼 UI 통합
    - _Requirements: 17.1, 17.2, 17.3_

  - [ ]* 16.2 내보내기 데이터 일치성 테스트 작성
    - **Property 14: 내보내기 데이터 일치성**
    - **Validates: Requirements 17.3**

- [x] 17. Checkpoint - 전체 기능 검증
  - Ensure all tests pass, ask the user if questions arise.

- [x] 18. 통합 테스트 및 성능 최적화
  - [x] 18.1 통합 테스트 작성
    - 파일 업로드 → 파싱 → 분석 전체 파이프라인 테스트
    - 필터 적용 시 모든 뷰 일관성 검증
    - 오류 파일 업로드 시 올바른 오류 메시지 표시 검증
    - _Requirements: 23.1, 23.4, 23.6, 23.10, 23.11, 23.12, 23.13_

  - [ ]* 18.2 결정론적 분석 결과 Property Test 작성
    - **Property 13: 결정론적 분석 결과**
    - **Validates: Requirements 21.1**

  - [x] 18.3 성능 최적화 및 마무리
    - Web Worker 기반 대용량 파일 처리 검증
    - TanStack Table 가상 스크롤 적용 확인
    - React.lazy 기반 탭 지연 로딩 확인
    - useMemo 의존성 최적화 검증
    - 한국어 날짜 형식(YYYY년 MM월) 표시 확인
    - _Requirements: 20.1, 20.2, 21.2, 21.3, 22.1, 22.2_

- [x] 19. Final Checkpoint - 전체 테스트 통과 확인
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- 모든 파일 처리는 클라이언트 측에서 수행 (서버 업로드 없음)
- Web Worker를 통해 대용량 파일 처리 시 UI 블로킹 방지
- `[1.1.3.11]` 패턴을 `[1.1.3.1]` 패턴보다 먼저 검사하여 오분류 방지

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1", "2.2"] },
    { "id": 3, "tasks": ["2.3", "3.1"] },
    { "id": 4, "tasks": ["3.2", "3.3", "4.1"] },
    { "id": 5, "tasks": ["4.2", "5.1"] },
    { "id": 6, "tasks": ["5.2", "5.3", "6.1", "6.3"] },
    { "id": 7, "tasks": ["6.2", "6.4", "6.5"] },
    { "id": 8, "tasks": ["8.1"] },
    { "id": 9, "tasks": ["8.2", "8.3", "8.4"] },
    { "id": 10, "tasks": ["8.5", "9.1", "9.2"] },
    { "id": 11, "tasks": ["9.3", "9.4", "10.1"] },
    { "id": 12, "tasks": ["11.1", "11.2", "12.1"] },
    { "id": 13, "tasks": ["13.1"] },
    { "id": 14, "tasks": ["15.1", "15.2"] },
    { "id": 15, "tasks": ["16.1"] },
    { "id": 16, "tasks": ["16.2", "18.1"] },
    { "id": 17, "tasks": ["18.2", "18.3"] }
  ]
}
```
