# Requirements Document

## Introduction

WBS(Work Breakdown Structure) Excel 파일을 업로드하여 업무 유형별, 담당자별, 월별, Track별 Jira Ticket 배분 현황과 완료 현황을 분석하는 클라이언트 기반 도구이다. 주요 분석 대상은 WBS 담당자 및 SKT/B 담당자의 월별 상위기획/상세설계 배분, Track 분포, SKT/B 담당자의 최종완료 현황이다.

## Glossary

- **System**: Assignee Workload Analyzer 웹 애플리케이션
- **WBS_File**: 사용자가 업로드하는 .xlsx 형식의 WBS Excel 파일
- **Required_Sheet**: "N NOVA T기획 WBS Structure" 이름의 시트
- **Analysis_Target_Row**: 진척집계대상 컬럼 값이 Y인 행 (공백 제거, 대소문자 무시 후 판별)
- **Task_Type**: 요약 컬럼 접두사 기반 업무 대분류 (상위기획, 상세설계)
- **Detail_SubType**: 상세설계의 세부분류 (업무 Flow, SB 작업, 기타 상세설계)
- **Monthly_Allocation**: 계획시작일~계획종료일 기간에 걸치는 모든 월에 해당 티켓을 1회씩 배분하는 방식
- **Completion_Count**: SKT/B점검일 기준 월에 최종완료로 집계되는 건수
- **Track**: WBS Level6 컬럼 값
- **Ticket**: 시트의 한 행을 하나의 Jira Ticket으로 간주한 분석 단위
- **Internal_Ticket_ID**: Jira Key 컬럼 부재 시 원본 행 번호를 기반으로 부여되는 내부 식별자
- **Data_Quality_Warning**: 분석을 중단하지 않으나 사용자에게 표시하는 데이터 품질 경고
- **Critical_Error**: 분석을 중단하는 치명적 오류

## Requirements

### Requirement 1: Excel 파일 업로드

**User Story:** 분석가로서, .xlsx 형식의 WBS 파일을 업로드하여 분석을 시작할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 사용자가 .xlsx 형식의 파일을 선택하여 업로드할 수 있는 UI를 제공한다.
2. WHEN 사용자가 파일을 선택하면, THE System SHALL 클라이언트 측에서 파일을 읽고 처리한다.
3. THE System SHALL 원본 데이터를 변경하지 않고 읽기 전용으로 처리한다.

### Requirement 2: 파일 형식 및 시트 유효성 검증

**User Story:** 분석가로서, 잘못된 파일을 업로드했을 때 명확한 오류 메시지를 받아 올바른 파일을 다시 선택할 수 있다.

#### Acceptance Criteria

1. WHEN 사용자가 .xlsx 이외 형식의 파일을 선택하면, THE System SHALL 파일 형식 오류를 표시하고 분석을 중단한다.
2. WHEN 업로드된 파일을 읽을 수 없으면, THE System SHALL 파일 읽기 실패 오류를 표시하고 분석을 중단한다.
3. WHEN 업로드된 파일에 "N NOVA T기획 WBS Structure" 시트가 없으면, THE System SHALL "'N NOVA T기획 WBS Structure' 시트가 포함된 WBS 파일을 선택해 주세요." 메시지를 표시하고 분석을 중단한다.
4. WHEN 필수 컬럼이 누락되면, THE System SHALL 누락된 컬럼 이름 목록을 사용자에게 표시하고 분석을 중단한다.
5. THE System SHALL 컬럼 이름 비교 시 앞뒤 공백을 제거(trim)한 후 비교한다.
6. IF 컬럼 이름이 정의된 이름과 다르면, THEN THE System SHALL 오류를 표시하고 컬럼 매핑을 추측하지 않는다.
7. WHEN 파일에 분석 대상 행이 없으면, THE System SHALL 빈 파일 또는 분석 대상 없음을 알리는 메시지를 표시한다.

### Requirement 3: 필수 컬럼 정의

**User Story:** 분석가로서, 분석에 필요한 컬럼이 명확히 정의되어 있어 올바른 WBS 파일을 준비할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 다음 12개 컬럼을 필수로 요구한다: 요약, 진척집계대상, 상태, 계획시작일, 계획종료일, SKT/B점검일, WBS 담당자, SKT/B 담당자, SBF_도메인, SBF_업무ID/명, WBS Level6, WBS Level7.
2. THE System SHALL 컬럼명의 앞뒤 공백을 제거한 후 필수 컬럼 존재 여부를 판단한다.

### Requirement 4: 분석 대상 행 필터링

**User Story:** 분석가로서, 진척집계대상 Y인 행만 분석에 포함되어 정확한 분석 결과를 얻을 수 있다.

#### Acceptance Criteria

1. THE System SHALL 진척집계대상 컬럼 값의 앞뒤 공백을 제거하고 대소문자를 무시하여 "Y"와 비교한다.
2. WHEN 진척집계대상 값이 정규화 후 "Y"이면, THE System SHALL 해당 행을 분석 대상에 포함한다.
3. WHEN 진척집계대상 값이 정규화 후 "Y"가 아니면, THE System SHALL 해당 행을 분석 대상에서 제외한다.

### Requirement 5: 업무 유형 분류

**User Story:** 분석가로서, Jira Ticket이 상위기획과 상세설계로 자동 분류되어 업무 유형별 분석을 수행할 수 있다.

#### Acceptance Criteria

1. WHEN 요약 컬럼 값이 "[1.1.1]"로 시작하면, THE System SHALL 해당 행을 업무 대분류 "상위기획"으로 분류한다.
2. WHEN 요약 컬럼 값이 "[1.1.3]"으로 시작하면, THE System SHALL 해당 행을 업무 대분류 "상세설계"로 분류한다.
3. WHEN 요약 컬럼 값이 "[1.1.3.11]"로 시작하면, THE System SHALL 상세설계 세부분류를 "SB 작업"으로 분류한다.
4. WHEN 요약 컬럼 값이 "[1.1.3.1]"로 시작하고 "[1.1.3.11]"로 시작하지 않으면, THE System SHALL 상세설계 세부분류를 "업무 Flow"로 분류한다.
5. WHEN 요약 컬럼 값이 "[1.1.3]"으로 시작하고 "[1.1.3.1]"이나 "[1.1.3.11]"로 시작하지 않으면, THE System SHALL 상세설계 세부분류를 "기타 상세설계"로 분류한다.
6. THE System SHALL "[1.1.3.11]" 패턴을 "[1.1.3.1]" 패턴보다 먼저 검사하여 오분류를 방지한다.
7. WHEN 요약 컬럼 값이 상위기획 또는 상세설계에 해당하지 않으면, THE System SHALL 해당 행을 주요 분석에서 제외하고 제외 건수와 사유를 표시한다.

### Requirement 6: 분석 데이터 필드

**User Story:** 분석가로서, 각 Ticket에 대해 필요한 모든 분석 필드가 추출되어 다양한 관점의 분석을 수행할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 각 분석 대상 Ticket에서 다음 필드를 추출한다: 업무 대분류, 상세설계 세부분류, 요약, 상태, 계획시작일, 계획종료일, SKT/B점검일, WBS 담당자, SKT/B 담당자, SBF_도메인, SBF_업무ID/명, Track(WBS Level6), WBS Level7.
2. THE System SHALL 담당자 이름과 Track 값의 앞뒤 공백을 제거(trim)한다.
3. WHEN 담당자 이름 또는 Track 값이 비어 있으면, THE System SHALL 해당 값을 "미지정"으로 표시한다.
4. THE System SHALL 날짜 값을 YYYY-MM-DD 형식으로 정규화한다.
5. THE System SHALL Y/N 값의 대소문자와 공백을 정규화한다.

### Requirement 7: 상태 및 최종완료 판정

**User Story:** 분석가로서, SKT/B점검일 기반의 완료 상태를 자동 판정하여 실제 완료 현황을 파악할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 원본 상태 값을 변경하지 않고 보존한다.
2. WHEN SKT/B점검일에 유효한 날짜가 존재하면, THE System SHALL 분석 상태를 "최종완료"로 설정한다(원본 상태와 무관하게 덮어쓴다).
3. WHEN SKT/B점검일이 비어 있거나 유효하지 않으면, THE System SHALL 분석 상태를 원본 상태와 동일하게 유지한다.
4. THE System SHALL 각 Ticket에 원본 상태, 분석 상태, 완료 플래그, SKT/B점검일을 보관하는 데이터 모델을 사용한다.
5. WHEN SKT/B점검일이 존재하나 SKT/B 담당자가 비어 있으면, THE System SHALL 해당 건을 "담당자 미지정" 완료로 집계하고 Data_Quality_Warning을 표시한다.

### Requirement 8: 월별 배분 규칙

**User Story:** 분석가로서, 계획 기간에 걸친 월별 배분 현황을 통해 월별 업무량을 파악할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 기본 배분 모드로 계획시작일~계획종료일 기간에 걸치는 모든 월에 해당 Ticket을 1회씩 배분한다.
2. WHEN 계획시작일이 2026-01-20이고 계획종료일이 2026-03-10이면, THE System SHALL 1월, 2월, 3월에 해당 Ticket을 각 1회 배분한다.
3. WHEN 계획시작일과 계획종료일이 동일하면, THE System SHALL 해당 월에만 1회 배분한다.
4. WHEN 계획종료일이 계획시작일보다 이르면, THE System SHALL 해당 행을 오류 데이터로 분류하고 월별 배분에서 제외한다.
5. WHEN 계획시작일 또는 계획종료일이 비어 있으면, THE System SHALL 해당 행을 월별 배분에서 제외하고 전체 건수에는 포함하며 Data_Quality_Warning을 표시한다.
6. THE System SHALL 동일 Ticket을 동일 담당자, 동일 월, 동일 조건에서 1회만 집계한다.
7. THE System SHALL 완료 건수 집계 시 계획 기간이 아닌 SKT/B점검일의 월을 기준으로 집계한다.
8. THE System SHALL 향후 배분 모드 확장(시작월만, 종료월만)이 가능한 구조로 설계한다.

### Requirement 9: Jira Ticket 식별

**User Story:** 분석가로서, 각 행이 고유하게 식별되어 분석 결과를 원본 데이터로 추적할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 시트의 한 행을 하나의 Ticket으로 간주한다.
2. WHEN 시트에 Jira Key 컬럼이 존재하면, THE System SHALL 해당 값을 Ticket 식별자로 사용한다.
3. WHEN 시트에 Jira Key 컬럼이 없으면, THE System SHALL 원본 행 번호를 Internal_Ticket_ID로 부여하여 식별자로 사용한다.
4. THE System SHALL SBF_업무ID/명 값이 중복될 수 있음을 고려하여 고유 키로 사용하지 않는다.
5. THE System SHALL "원본 Ticket 건수"와 "월별 배분 건수"를 명확히 구분하여 표시한다.
6. THE System SHALL 집계값과 원본 Ticket 건수의 차이를 설명하는 도움말(tooltip 또는 help text)을 제공한다.

### Requirement 10: 요약 뷰 (Summary)

**User Story:** 분석가로서, 업로드된 파일의 전체 현황을 KPI로 한눈에 파악할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 다음 KPI를 표시한다: 전체 로드 행수, 진척집계대상 Y 행수, 분석 대상 Ticket수, 상위기획 건수, 상세설계 건수, 업무 Flow 건수, SB 작업 건수, 기타 상세설계 건수, 최종완료 건수, 제외/오류 건수.
2. WHEN 필터가 적용되면, THE System SHALL KPI 수치를 필터 조건에 맞게 업데이트한다.

### Requirement 11: WBS 담당자 분석 뷰

**User Story:** 분석가로서, WBS 담당자별 월별 업무 배분과 Track 분포를 파악하여 업무 분배를 검토할 수 있다.

#### Acceptance Criteria

1. THE System SHALL WBS 담당자별 월별 상위기획 배분 건수를 표시한다.
2. THE System SHALL WBS 담당자별 월별 상세설계 배분 건수를 표시한다.
3. THE System SHALL WBS 담당자별 상세설계 세부분류(업무 Flow, SB 작업, 기타 상세설계) 건수를 표시한다.
4. THE System SHALL WBS 담당자별 월별 전체 배분 건수를 표시한다.
5. THE System SHALL WBS 담당자별 Track 분포(건수 및 비율)를 표시한다.
6. THE System SHALL WBS 담당자별 상세 Ticket 목록을 조회할 수 있는 기능을 제공한다.
7. WHEN WBS 담당자가 비어 있는 Ticket이 존재하면, THE System SHALL "미지정" 건수를 별도 표시한다.
8. THE System SHALL 담당자×월 크로스탭 테이블을 제공한다.
9. THE System SHALL 월별 Stacked 또는 Grouped Bar 차트를 제공한다.
10. THE System SHALL Track별 Bar 차트 또는 비율 차트를 제공한다.

### Requirement 12: SKT/B 담당자 분석 뷰

**User Story:** 분석가로서, SKT/B 담당자별 월별 배분과 최종완료 현황을 파악하여 진행 상황을 모니터링할 수 있다.

#### Acceptance Criteria

1. THE System SHALL SKT/B 담당자별 월별 상위기획 배분 건수를 표시한다.
2. THE System SHALL SKT/B 담당자별 월별 상세설계 배분 건수를 표시한다.
3. THE System SHALL SKT/B 담당자별 상세설계 세부분류 건수를 표시한다.
4. THE System SHALL SKT/B 담당자별 월별 전체 배분 건수를 표시한다.
5. THE System SHALL SKT/B 담당자별 Track 분포(건수 및 비율)를 표시한다.
6. THE System SHALL SKT/B 담당자별 SKT/B점검일 기준 월별 최종완료 건수를 표시한다.
7. THE System SHALL 배분 지표와 완료 지표를 UI에서 명확히 분리하여 표시한다.
8. WHEN SKT/B 담당자가 비어 있는 Ticket이 존재하면, THE System SHALL "미지정" 건수를 별도 표시한다.

### Requirement 13: Track 분석 뷰

**User Story:** 분석가로서, Track(WBS Level6)별 업무 분포와 담당자 배분을 파악하여 Track 간 업무량 균형을 검토할 수 있다.

#### Acceptance Criteria

1. THE System SHALL Track별 전체 Ticket 건수를 표시한다.
2. THE System SHALL Track별 상위기획/상세설계 분포를 표시한다.
3. THE System SHALL Track별 업무 Flow, SB 작업, 기타 상세설계 건수를 표시한다.
4. THE System SHALL Track별 WBS 담당자 분포를 표시한다.
5. THE System SHALL Track별 SKT/B 담당자 분포를 표시한다.
6. THE System SHALL Track별 월별 배분 추이를 표시한다.
7. WHEN Track 값이 비어 있는 Ticket이 존재하면, THE System SHALL "미지정" 건수를 별도 표시한다.

### Requirement 14: 상세 데이터 뷰

**User Story:** 분석가로서, 전체 분석 데이터를 상세 테이블로 확인하고 원본 데이터를 추적할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 다음 컬럼을 포함한 전체 데이터 테이블을 제공한다: Internal_Ticket_ID 또는 Jira Key, 요약, 업무 대분류, 상세설계 세부분류, 원본 상태, 분석 상태, 계획시작일, 계획종료일, SKT/B점검일, WBS 담당자, SKT/B 담당자, SBF_도메인, SBF_업무ID/명, Track, WBS Level7.
2. THE System SHALL 각 컬럼 기준 정렬 기능을 제공한다.
3. THE System SHALL 텍스트 검색 기능을 제공한다.
4. THE System SHALL 페이지네이션 기능을 제공한다.

### Requirement 15: 공통 필터

**User Story:** 분석가로서, 다양한 조건으로 필터링하여 원하는 관점의 분석 결과를 확인할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 다음 필터 항목을 제공한다: 분석 연도, 분석 월/기간, 업무 대분류, 상세설계 세부분류, 원본 상태, 분석 상태, WBS 담당자, SKT/B 담당자, SBF_도메인, Track, WBS Level7.
2. THE System SHALL 여러 필터를 동시에 적용할 수 있는 기능을 제공한다.
3. THE System SHALL 전체 필터를 한 번에 초기화하는 기능을 제공한다.
4. WHEN 필터가 적용되면, THE System SHALL 모든 뷰(요약, 차트, 테이블)에 동일한 필터 조건을 반영한다.

### Requirement 16: 데이터 품질 및 오류 처리

**User Story:** 분석가로서, 데이터 오류와 품질 문제를 확인하여 원본 WBS 데이터를 개선할 수 있다.

#### Acceptance Criteria

1. WHEN 파일 형식 오류, 읽기 실패, 시트 누락, 필수 컬럼 누락이 발생하면, THE System SHALL Critical_Error로 분류하고 분석을 중단한다.
2. WHEN 날짜 오류, 담당자 미기입, Track 미기입, 분류 불가 행, 점검일 존재하나 SKT/B 담당자 미기입, 중복 의심 행이 발견되면, THE System SHALL Data_Quality_Warning으로 분류하고 분석을 계속한다.
3. THE System SHALL 제외된 행의 목록과 제외 사유를 표시한다.

### Requirement 17: 내보내기(Export)

**User Story:** 분석가로서, 분석 결과를 Excel 또는 CSV로 내보내어 보고서 작성에 활용할 수 있다.

#### Acceptance Criteria

1. THE System SHALL Excel(다중 시트) 또는 CSV 형식으로 내보내기 기능을 제공한다.
2. THE System SHALL 다음 데이터를 내보내기 대상으로 지원한다: 요약, WBS 담당자 월별 배분, SKT/B 담당자 월별 배분, SKT/B 완료 월별 현황, Track 분석, 필터 적용 상세 데이터, 제외/오류 데이터.
3. WHEN 필터가 적용된 상태에서 내보내기하면, THE System SHALL 필터 조건이 반영된 데이터를 내보낸다.

### Requirement 18: UI 구조

**User Story:** 분석가로서, 탭 기반 네비게이션으로 각 분석 뷰를 편리하게 전환할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 단일 페이지에서 탭 네비게이션 방식으로 각 분석 뷰를 전환할 수 있는 UI를 제공한다.
2. THE System SHALL 요약, WBS 담당자 분석, SKT/B 담당자 분석, Track 분석, 상세 데이터 탭을 제공한다.

### Requirement 19: 비기능 요구사항 - 보안 및 프라이버시

**User Story:** 분석가로서, 업로드한 파일이 외부 서버로 전송되지 않아 데이터 보안을 유지할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 모든 파일 처리를 클라이언트 측에서 수행하고 서버로 파일을 업로드하지 않는다.
2. IF 서버 측 처리가 필요한 경우가 발생하면, THEN THE System SHALL 사용자에게 명시적으로 고지한다.

### Requirement 20: 비기능 요구사항 - 성능

**User Story:** 분석가로서, 대용량 WBS 파일도 원활하게 분석할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 대용량 WBS 파일 처리 시 UI가 멈추지 않도록 비동기 처리 또는 Web Worker를 활용한다.
2. THE System SHALL 파일 처리 중 진행 상태를 사용자에게 표시한다.

### Requirement 21: 비기능 요구사항 - 데이터 일관성

**User Story:** 분석가로서, 동일 파일과 동일 조건에서 항상 동일한 결과를 얻어 분석의 신뢰성을 확보할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 동일 파일과 동일 필터 조건에서 항상 동일한 분석 결과를 생성한다(결정론적 결과).
2. THE System SHALL 차트와 테이블에 동일한 필터 및 집계 규칙을 적용한다.
3. THE System SHALL 집계 결과에서 상세 Ticket 목록으로 추적할 수 있는 기능(drill-down)을 제공한다.

### Requirement 22: 비기능 요구사항 - 한국어 날짜 형식

**User Story:** 분석가로서, 한국어 날짜 형식으로 데이터를 확인할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 날짜를 YYYY-MM-DD 형식으로 표시한다.
2. THE System SHALL 월 표시 시 YYYY년 MM월 형식을 지원한다.

### Requirement 23: 테스트 시나리오

**User Story:** 개발자로서, 주요 기능에 대한 테스트 케이스를 정의하여 기능 정확성을 검증할 수 있다.

#### Acceptance Criteria

1. THE System SHALL 유효한 파일 업로드 시 정상 분석을 완료한다.
2. WHEN 시트가 누락된 파일이 업로드되면, THE System SHALL 올바른 오류 메시지를 표시한다.
3. WHEN 필수 컬럼이 누락된 파일이 업로드되면, THE System SHALL 누락된 컬럼명을 표시한다.
4. THE System SHALL 진척집계대상 Y/non-Y 혼합 데이터를 정확히 필터링한다.
5. THE System SHALL "[1.1.3.11]"과 "[1.1.3.1]" 접두사를 정확히 구분하여 분류한다.
6. THE System SHALL SKT/B점검일 존재 시 분석 상태를 "최종완료"로 정확히 판정한다.
7. THE System SHALL 여러 월에 걸친 기간의 월별 배분을 정확히 수행한다.
8. THE System SHALL 계획시작일=계획종료일인 경우 해당 월 1회 배분을 정확히 수행한다.
9. WHEN 계획종료일이 시작일보다 이르면, THE System SHALL 해당 행을 오류로 분류한다.
10. THE System SHALL 담당자 또는 Track이 비어 있는 경우 "미지정"으로 정확히 처리한다.
11. THE System SHALL 동일 Ticket의 동일 월 중복 집계를 방지한다.
12. THE System SHALL 필터 적용 시 모든 뷰에서 일관된 결과를 표시한다.
13. THE System SHALL 내보내기 데이터가 화면 표시 데이터와 일치함을 보장한다.
