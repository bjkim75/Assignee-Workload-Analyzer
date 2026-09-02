# Requirements Document

## Introduction

Assignee Workload Analyzer는 현재 엑셀의 `[N]SBF_도메인` 컬럼을 읽어 `sbfDomain` 필드로 저장하고, 이를 "도메인" 개념으로 앱 전반의 그룹핑/필터/표시/내보내기에 사용한다. 새 엑셀 포맷에는 `[N]모듈명` 컬럼(예: `[T기획]CVM`, `[T기획]상담` 등 18종)이 추가되었다.

이 기능은 그룹핑 기준을 `[N]SBF_도메인`에서 `[N]모듈명`으로 **완전히 대체**한다. 파싱, 필수 컬럼 검증, 집계, 타임라인, 칸반보드, 상세 뷰, 필터, 내보내기 등 도메인 개념을 사용하는 모든 지점이 모듈명 기준으로 동작하도록 전환한다. 하위 호환은 제공하지 않으며, `[N]모듈명` 컬럼이 없는 엑셀은 업로드를 거부한다.

### 사용자 승인된 결정사항

1. **완전 대체**: `[N]SBF_도메인` 대신 `[N]모듈명`을 읽어 그룹핑/필터/표시/내보내기에 사용한다. 기존 SBF_도메인 데이터는 더 이상 그룹핑에 사용하지 않는다.
2. **하위 호환 없음**: `[N]모듈명` 컬럼을 필수 컬럼에 포함하고, 없으면 검증 실패(업로드 거부)로 처리한다.
3. **전 화면 일괄 적용**: 도메인 칸반보드, Milestone Timeline(도메인 그룹핑), SBF 업무 ID 분석/상세 뷰, CSV/Excel 내보내기 등 그룹핑을 쓰는 모든 화면에 적용한다.
4. **내부 식별자 리네이밍 (확정)**: 내부 식별자를 모듈명 의미로 리네이밍한다 — `ParsedTicket.sbfDomain`→`sbfModule`, `TaskIdGroup.domain`→`module`, 경고 타입 `multi_domain`→`multi_module`, 필터 `FilterState.sbfDomains`→`sbfModules`.
5. **필수 컬럼 구성 (확정)**: `[N]SBF_도메인`은 Required_Columns에서 제거하고 `[N]모듈명`을 포함한다.
6. **UI/산출물 명칭 (확정)**: `도메인 칸반보드`→`모듈 칸반보드`(탭 라벨/화면 제목), 상세 뷰 컬럼 헤더 및 검색 placeholder의 `SBF_도메인`/`도메인`→`모듈명`, 내보내기 헤더 `SBF_도메인`→`모듈명`으로 변경한다.
7. **다중 모듈 경고 (확정)**: 기존 `multi_domain` 경고는 생성 로직이 미구현 상태이므로, 이번 작업에서는 타입명만 `multi_module`로 리네이밍하고 신규 생성 로직은 구현하지 않는다.

## Glossary

- **Module_Name**: 새 엑셀의 `[N]모듈명` 컬럼에서 읽는 값. 그룹핑/필터/표시/내보내기의 기준이 되는 식별자. 값 예시는 `[T기획]CVM`, `[T기획]상담`, `[T기획]데이터`, `[T기획]상품(EPC)` 등 18종이며, 기존 도메인과 달리 `01.`, `02.` 같은 숫자 접두어가 없다.
- **SBF_Domain (deprecated)**: 기존 `[N]SBF_도메인` 컬럼에서 읽던 값. 이 기능 이후 그룹핑/필터/표시/내보내기 목적으로는 더 이상 사용하지 않는다. "deprecated"는 그룹핑 용도로서의 폐기를 의미한다.
- **Module_Group**: Module_Name 값을 기준으로 티켓을 묶은 그룹. 기존 "도메인 그룹(Domain Group)"의 대체 개념이며, 칸반보드/타임라인/집계에서 사용한다.
- **Parser**: 엑셀 행(`Record<string, unknown>`)을 정규화된 필드로 변환하는 구성요소 (`src/core/normalizer.ts`의 `normalizeRow`).
- **Validator**: 업로드된 엑셀이 필수 시트와 필수 컬럼을 갖추었는지 검증하는 구성요소.
- **Required_Columns**: 업로드 검증 시 반드시 존재해야 하는 컬럼 목록 (`src/utils/constants.ts`의 `REQUIRED_COLUMNS`).
- **TaskId_Aggregator**: 티켓을 `sbfTaskId` 기준으로 그룹핑하여 `TaskIdGroup`을 만드는 구성요소 (`src/core/sbf/taskIdAggregator.ts`).
- **Timeline_Layout**: Milestone Timeline의 계층 트리와 정렬을 구성하는 구성요소 (`src/core/sbf/timelineLayout.ts`).
- **Module_Kanban_View**: Module_Name별 매트릭스를 표시하는 화면. 기존 "도메인 칸반보드"의 대체.
- **UNASSIGNED_LABEL**: 값이 비어 있을 때 표시하는 정규화 레이블. 현재 값은 `미지정`.
- **Module_Sort_Order**: Timeline_Layout에서 Module_Group을 정렬하는 순서 규칙. 숫자 접두어가 있으면 숫자 오름차순 우선, 없으면 한국어 로케일 문자열 정렬로 fallback, `미지정`은 항상 맨 뒤.

## Requirements

### Requirement 1: 모듈명 파싱

**User Story:** As a 데이터 분석가, I want 시스템이 엑셀에서 `[N]모듈명` 값을 읽어 저장하기를, so that 모듈명을 그룹핑/필터/표시/내보내기에 사용할 수 있다.

#### Acceptance Criteria

1. WHEN 엑셀 행이 정규화될 때, THE Parser SHALL `[N]모듈명` 컬럼 값을 읽어 `sbfModule` 필드에 저장한다.
2. WHEN `[N]모듈명` 값이 존재할 때, THE Parser SHALL 앞뒤 공백을 제거한 값을 저장한다.
3. IF `[N]모듈명` 값이 비어 있거나 공백만 존재하면, THEN THE Parser SHALL `sbfModule` 값을 UNASSIGNED_LABEL(`미지정`)로 정규화한다.
4. THE Parser SHALL `[N]SBF_도메인` 값을 그룹핑/필터/표시/내보내기 목적으로 사용하지 않는다.

### Requirement 2: 필수 컬럼 검증

**User Story:** As a 데이터 분석가, I want 시스템이 `[N]모듈명` 컬럼이 없는 엑셀을 거부하기를, so that 그룹핑에 필요한 데이터가 항상 존재함을 보장할 수 있다.

#### Acceptance Criteria

1. THE Required_Columns SHALL `[N]모듈명` 컬럼을 포함한다.
2. THE Required_Columns SHALL `[N]SBF_도메인` 컬럼을 포함하지 않는다.
3. IF 업로드된 엑셀에 `[N]모듈명` 컬럼이 없으면, THEN THE Validator SHALL 검증 실패로 처리하고 업로드를 거부한다.
4. WHEN `[N]모듈명` 컬럼 누락으로 검증이 실패할 때, THE Validator SHALL 누락된 컬럼 이름을 포함한 오류 정보를 반환한다.

> **확정 (Q1)**: `[N]SBF_도메인`은 Required_Columns에서 제거한다. 완전 대체 방침에 따라 그룹핑에 불필요하므로 필수 컬럼 목록에서 제외한다. 필수 컬럼 집합은 기존 13개에서 `[N]SBF_도메인`을 빼고 `[N]모듈명`을 넣은 형태로 구성한다(총 13개 유지).

### Requirement 3: 모듈명 기준 집계

**User Story:** As a 데이터 분석가, I want TaskId_Aggregator가 모듈명 기준으로 그룹을 구성하기를, so that 업무 ID 분석이 모듈명을 그룹 식별자로 사용할 수 있다.

#### Acceptance Criteria

1. WHEN 티켓들을 `sbfTaskId` 기준으로 집계할 때, THE TaskId_Aggregator SHALL 그룹의 모듈 식별자(`TaskIdGroup.module`)를 티켓들의 `sbfModule` 값에서 결정한다.
2. THE TaskId_Aggregator SHALL 그룹의 모듈 식별자로 `미지정`이 아닌 첫 번째 Module_Name 값을 사용한다.
3. THE 다중 모듈 경고 타입 SHALL `multi_module`로 명명한다(기존 `multi_domain` 타입명의 리네이밍).

> **확정 (Q2)**: 내부 식별자를 모듈명 의미로 리네이밍한다 — `TaskIdGroup.domain` → `module`, 경고 타입 `multi_domain` → `multi_module`, `ParsedTicket.sbfDomain` → `sbfModule`.

> **확정 (다중 모듈 경고)**: 조사 결과 기존 `multi_domain` 경고는 타입만 정의되어 있고 실제 생성 로직이 미구현/주석 상태였다. 이번 작업 범위는 "기존 동작을 유지하되 타입명만 `multi_module`로 리네이밍"하는 것으로 한정하며, 신규 경고 생성 로직은 새로 구현하지 않는다. 따라서 "다중 모듈 경고를 생성한다"는 인수 조건은 제외한다.

### Requirement 4: 타임라인 모듈 그룹핑 및 정렬

**User Story:** As a 프로젝트 관리자, I want Milestone Timeline이 모듈명 기준으로 그룹핑하고 정렬하기를, so that 모듈별 진행 상황을 타임라인에서 확인할 수 있다.

#### Acceptance Criteria

1. WHILE 모듈 그룹핑이 활성화된 상태에서, THE Timeline_Layout SHALL 업무 ID 행을 Module_Name 기준으로 묶는다.
2. WHEN Module_Group을 정렬할 때, THE Timeline_Layout SHALL Module_Sort_Order 규칙을 적용한다.
3. WHERE Module_Name에 선두 숫자 접두어가 존재하면, THE Timeline_Layout SHALL 해당 숫자 오름차순을 우선 적용한다.
4. IF Module_Name에 선두 숫자 접두어가 없으면, THEN THE Timeline_Layout SHALL 한국어 로케일 기준 문자열 정렬을 적용한다.
5. WHERE Module_Name 값이 `미지정`이면, THE Timeline_Layout SHALL 해당 Module_Group을 정렬 결과의 맨 뒤에 배치한다.

> **참고**: Module_Name 값(`[T기획]CVM` 등)에는 기존 도메인과 달리 `01.`, `02.` 같은 숫자 접두어가 없으므로, 실제로는 문자열 정렬(fallback) 경로로 동작한다. 이 동작은 요구사항으로 명시된 것이며 회귀가 아니다.

### Requirement 5: 모듈명 기준 필터

**User Story:** As a 데이터 분석가, I want 필터가 모듈명 기준으로 동작하기를, so that 특정 모듈의 티켓만 선별할 수 있다.

#### Acceptance Criteria

1. THE 필터 상태 필드 SHALL `FilterState.sbfModules`로 명명한다(기존 `FilterState.sbfDomains`의 리네이밍).
2. WHEN `FilterState.sbfModules`에 모듈 선택 값이 존재할 때, THE 필터 로직 SHALL 선택된 Module_Name 값에 해당하는 티켓만 통과시킨다.
3. IF `FilterState.sbfModules` 선택 값이 비어 있으면, THEN THE 필터 로직 SHALL 모듈 기준으로 티켓을 제외하지 않는다.
4. THE FilterPanel SHALL 티켓들의 Module_Name 값에서 필터 옵션을 수집하여 표시한다.

> **확정 (Q3)**: 필터 필드 `FilterState.sbfDomains`를 `sbfModules`로 리네이밍한다.

### Requirement 6: 칸반보드 모듈 표시

**User Story:** As a 프로젝트 관리자, I want 칸반보드가 모듈명별 매트릭스를 표시하기를, so that 모듈 단위로 업무 분포를 파악할 수 있다.

#### Acceptance Criteria

1. THE Module_Kanban_View SHALL Module_Name 기준으로 매트릭스를 구성한다.
2. THE Module_Kanban_View SHALL 모듈 개수를 화면에 표시한다.
3. THE TabNavigation 탭 라벨 SHALL `모듈 칸반보드`로 표시한다(기존 `도메인 칸반보드`에서 변경).
4. THE Module_Kanban_View 화면 제목 SHALL `모듈 칸반보드`로 표시한다(기존 `도메인 칸반보드`에서 변경).

> **확정 (Q4)**: 탭/화면 라벨을 `도메인 칸반보드`에서 `모듈 칸반보드`로 변경한다(TabNavigation 탭 라벨 및 화면 제목 포함).

### Requirement 7: 상세 뷰 모듈 컬럼

**User Story:** As a 데이터 분석가, I want 상세 뷰가 모듈명 컬럼을 표시하기를, so that 각 티켓의 모듈명을 표에서 확인할 수 있다.

#### Acceptance Criteria

1. THE DetailView SHALL 각 티켓의 `sbfModule` 값을 컬럼으로 표시한다.
2. THE DetailView 컬럼 헤더 SHALL `모듈명`으로 표시한다(기존 `SBF_도메인`에서 변경).
3. THE SBFTaskIdView 컬럼 헤더 SHALL `모듈명`으로 표시한다(기존 `도메인`에서 변경).
4. THE SBFTaskIdView 검색 placeholder SHALL `모듈명`을 사용한다(기존 `도메인`에서 변경).

> **확정 (Q5)**: 상세 뷰 컬럼 헤더를 변경한다 — DetailView의 `SBF_도메인` 헤더를 `모듈명`으로, SBFTaskIdView의 `도메인` 컬럼 헤더 및 검색 placeholder의 `도메인`을 `모듈명`으로 변경한다.

### Requirement 8: 모듈명 기준 내보내기

**User Story:** As a 데이터 분석가, I want CSV/Excel 내보내기가 모듈명 값을 포함하기를, so that 내보낸 파일에서 모듈명 기준으로 데이터를 활용할 수 있다.

#### Acceptance Criteria

1. WHEN 상세 데이터를 CSV로 내보낼 때, THE csvExporter SHALL 각 티켓의 `sbfModule` 값을 해당 컬럼에 출력한다.
2. WHEN 상세 데이터를 CSV로 내보낼 때, THE csvExporter SHALL 해당 컬럼 헤더를 `모듈명`으로 출력한다(기존 `SBF_도메인`에서 변경).
3. WHEN 상세 데이터를 Excel로 내보낼 때, THE excelExporter SHALL 각 티켓의 `sbfModule` 값을 해당 컬럼에 출력한다.
4. WHEN 상세 데이터를 Excel로 내보낼 때, THE excelExporter SHALL 해당 컬럼 헤더를 `모듈명`으로 출력한다(기존 `SBF_도메인`에서 변경).

> **확정 (Q6)**: 내보내기 헤더를 변경한다 — csvExporter/excelExporter의 `SBF_도메인` 헤더를 `모듈명`으로 변경한다.

### Requirement 9: 빈 모듈명 처리 일관성

**User Story:** As a 데이터 분석가, I want 빈 모듈명이 일관되게 `미지정`으로 처리되기를, so that 값이 없는 티켓도 그룹핑/표시/정렬에서 예측 가능하게 다뤄진다.

#### Acceptance Criteria

1. WHEN Module_Name 값이 비어 있는 티켓을 그룹핑할 때, THE 시스템 SHALL 해당 티켓을 UNASSIGNED_LABEL(`미지정`) 모듈로 처리한다.
2. THE 시스템 SHALL 기존 빈 도메인 처리와 동일하게 빈 Module_Name을 `미지정`으로 정규화한다.

### Requirement 10: 기존 테스트의 모듈명 기준 갱신

**User Story:** As a 개발자, I want 기존 테스트가 모듈명 기준으로 갱신되기를, so that 변경된 동작이 자동 테스트로 검증된다.

#### Acceptance Criteria

1. THE 테스트 스위트 SHALL 파싱이 `[N]모듈명`을 읽어 `sbfModule`에 저장함을 검증한다.
2. THE 테스트 스위트 SHALL `[N]모듈명` 누락 시 검증이 실패함을 검증한다.
3. THE 테스트 스위트 SHALL 집계/타임라인/필터/내보내기가 Module_Name 기준으로 동작함을 검증한다.
4. THE 테스트 스위트 SHALL Module_Sort_Order 정렬 동작(숫자 접두어 없는 경우 문자열 정렬, `미지정` 맨 뒤)을 검증한다.
5. THE 테스트 스위트 SHALL 집계 결과가 `TaskIdGroup.module` 필드를 사용함을 검증하되, 다중 모듈 경고(`multi_module`) 생성 동작은 신규 구현 대상이 아니므로 검증 범위에서 제외한다.
