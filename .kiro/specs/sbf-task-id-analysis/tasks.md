# Implementation Plan: SBF 업무 ID 분석

## 개요

기존 Assignee Workload Analyzer에 "SBF 업무 ID 분석" 탭을 추가한다. 4개 Phase로 나누어 구현하며, Phase 1-2가 MVP에 해당한다.

## Tasks

- [x] 1. Phase 1: 기반 구조
  - [x] 1.1 '키' 컬럼 추가
    - constants.ts에 '키' 추가
    - types.ts ParsedTicket에 jiraKey 필드 추가
    - normalizer.ts normalizeRow에 키 매핑 추가
    - useAnalysis.ts에서 jiraKey 설정
    - 통합 테스트 업데이트
    - _Requirements: 2.1_

  - [x] 1.2 SBF 핵심 타입 정의 (src/core/sbf/types.ts)
    - SbfTicket, TaskIdGroup, MilestoneDefinition, ConnectionCandidate 등
    - SbfAnalysisStatus, IdType, MilestoneCategory 타입
    - TaskIdWarning, ConnectionEvidence 인터페이스
    - _Requirements: 2.2, 2.3, 5.1, 5.2_

  - [x] 1.3 Milestone 규칙 모듈 (src/core/sbf/milestoneRules.ts)
    - UPPER_PLANNING_MILESTONES 정의
    - WORKFLOW_MILESTONES 정의 (초안→상세→상세보완→Revise)
    - SB_WORK_MILESTONES 정의 (v0.2→v0.8→v1.0→Figma→Revise)
    - getMilestoneOrder() 함수
    - _Requirements: 4.2, 4.3, 4.4_

  - [x] 1.4 Milestone 파서 (src/core/sbf/milestoneParser.ts)
    - parseBracketSections(summary): string[] - 대괄호 구간 파싱
    - parseMilestone(summary, taskType): MilestoneResult
    - 패턴 매칭 로직
    - 미분류 시 '기타' + 원본 보존
    - _Requirements: 4.1, 4.5_

  - [x] 1.5 Milestone 파서 테스트
    - 상위기획 Milestone 파싱 검증
    - 업무 Flow Milestone 매핑 검증
    - SB 작업 Milestone 매핑 검증
    - 미분류 케이스 처리 검증
    - _Requirements: 19.1_

  - [x] 1.6 SBF 상태 판정 (src/core/sbf/sbfStatusDeterminer.ts)
    - determineSbfStatus(): 기존 확장
    - 날짜 검증 (점검일 < 시작일)
    - 지연 일수 계산
    - 제외+점검일 경고
    - 점검일+담당자미지정 경고
    - _Requirements: 7.1, 7.2, 7.3, 7.4_

  - [x] 1.7 업무 ID 집계 모듈 (src/core/sbf/taskIdAggregator.ts)
    - aggregateByTaskId(): 그룹핑
    - classifyIdType(): ID 유형 분류
    - computeTaskIdStatus(): 현재 Milestone 판정
    - computeCompletionRate(): 완료율 계산
    - _Requirements: 5.1, 5.2, 5.3, 8.1, 8.2_

  - [x] 1.8 업무 ID 집계 테스트
    - ID 유형 분류 정확성
    - Milestone 순서 판정
    - 현재 Milestone 판정 (진행중/대기/완료)
    - 단계 역전 탐지
    - 완료율 계산
    - _Requirements: 19.1_

  - [x] 1.9 Checkpoint - Phase 1 핵심 로직 검증
    - 모든 테스트 통과
    - 기존 테스트 회귀 없음

- [x] 2. Phase 2: UI 기본 (MVP)
  - [x] 2.1 탭 등록
    - TabNavigation.tsx에 'SBF 업무 ID 분석' 탭 추가
    - App.tsx에 lazy import 및 라우팅
    - 탭 순서: 요약 → SBF 업무 ID 분석 → Track → WBS → SKT/B
    - _Requirements: 1.1_

  - [x] 2.2 SbfAnalysisContext 구현
    - 기존 AnalysisContext의 tickets를 소스로 사용
    - SbfTicket 변환 (Milestone 파싱 포함)
    - TaskIdGroup 집계
    - selectedTaskId 상태 관리
    - _Requirements: 20.1, 20.2_

  - [x] 2.3 SBFTaskIdView 메인 뷰
    - 3단 구조: 필터 + 목록 + 상세
    - Empty State (선택 전)
    - 로딩/에러 상태
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [x] 2.4 업무 ID 목록 테이블
    - @tanstack/react-table 사용
    - 필수 컬럼 표시
    - 검색, 정렬, 페이지네이션
    - 행 선택 및 강조
    - _Requirements: 10.1, 10.2_

  - [x] 2.5 선택 업무 ID 요약 (KPI)
    - KPICard 재사용
    - 업무 기본정보
    - Milestone 상태
    - Ticket 수 상세
    - 한 줄 요약 문구 생성
    - _Requirements: 11.1, 11.2_

  - [x] 2.6 Jira Ticket 상세 목록
    - 전체 컬럼 테이블
    - 정렬, 검색
    - 상태별 색상 표시
    - _Requirements: 16.1, 16.2_

  - [x] 2.7 Checkpoint - Phase 2 UI 기본 검증
    - 탭 표시 확인
    - 업무 ID 선택 시 상세 갱신
    - 빌드 통과

- [x] 3. Phase 3: 분석 강화
  - [x] 3.1 Milestone 흐름도 (MilestoneFlow)
    - 상위기획 → Flow → SB → 점검 시각화
    - Milestone 노드별 상태/건수/담당자
    - 다중 Track 처리
    - Milestone 클릭 필터링
    - _Requirements: 12.1, 12.2, 12.3_

  - [x] 3.2 월별 Ticket 분포 차트
    - Milestone별 분포
    - 상태별 분포
    - 계획 vs 실제 비교
    - 차트 모드 전환
    - _Requirements: 15.1, 15.2, 15.3_

  - [x] 3.3 WBS 담당자별 분석
    - 담당자별 상태 현황 표
    - Drill-down Ticket 목록
    - 미지정 강조
    - _Requirements: 13.1, 13.2, 13.3_

  - [x] 3.4 SKT/B 담당자별 분석
    - 담당자별 상태 및 점검 지표
    - Drill-down Ticket 목록
    - 미지정 강조
    - _Requirements: 14.1, 14.2, 14.3_

  - [x] 3.5 위험 및 데이터 품질 (WarningDetector)
    - 19종 이상 탐지 구현
    - 심각도 분류
    - Badge 클릭 필터링
    - _Requirements: 17.1, 17.2, 17.3_

  - [x] 3.6 상위기획-상세설계 연결 (ConnectionResolver)
    - 도메인/업무명/Level7/담당자 비교
    - 연결 상태 판정
    - 후보 목록 및 근거 표시
    - 미연결 건수 표시
    - _Requirements: 6.1, 6.2, 6.3_

  - [x] 3.7 Checkpoint - Phase 3 분석 기능 검증

- [x] 4. Phase 4: 완성도
  - [x] 4.1 필터 연동
    - SBF 탭 전용 필터 (연결 상태, 위험 유형)
    - 기존 필터와의 관계 정리
    - 필터 초기화
    - _Requirements: 9.1, 18.4_

  - [x] 4.2 상호 필터링
    - Milestone 선택 → Ticket 목록 필터
    - 담당자 선택 → Ticket 목록 필터
    - 경고 Badge → Ticket 필터
    - _Requirements: 16.2, 17.3_

  - [x] 4.3 성능 최적화
    - useMemo 최적화
    - 대용량 목록 가상 스크롤 검토
    - 불필요 재계산 방지
    - _Requirements: 18.4_

  - [x] 4.4 통합 테스트
    - 26개 시나리오 커버
    - 기존 탭 회귀 테스트
    - Fixture 데이터 (B1002, B3024, BA074, RM-BP-P001)
    - _Requirements: 19.1, 19.2_

  - [x] 4.5 Final Checkpoint
    - 전체 테스트 통과
    - 빌드 통과
    - 기존 기능 정상 동작

## Notes

- Phase 1-2가 MVP. Phase 3-4는 점진적 강화.
- 상위기획-상세설계 연결(3.6)은 MVP 이후 구현. 초기에는 연결 상태 표시만.
- '키' 컬럼 추가 시 기존 분석에 영향이 없도록 주의.
- Milestone 매핑 규칙은 데이터 확인 후 조정 필요 가능.
- Open Questions(requirements.md 21번) 확인 후 구현 시작 권장.

## Implementation Notes (구현 시 변경사항)

- Task 3.1 (Milestone 흐름도): 사용자 요청으로 삭제됨
- Task 4.1 (필터 연동): SBF 탭은 필터를 사용하지 않음 (전체 데이터 대상으로 변경)
- multi_domain 경고 생성 제거 (사용자 요청)
- 담당자 일정 중복 경고 추가 (assignee_schedule_overlap): WBS + SKT/B 모두 검사, 겹침/중복 구분
- nextMilestone: 표준 순서 기준 다음 Milestone (ALL_MILESTONES에서 order 다음)
- KPI 표시에서 지연/데이터이상/완료율/연결상태 제거 (사용자 요청)
- 지연일수 컬럼 UI 제거 (로직은 유지)
- Jira Ticket 상세 요약: 전체 텍스트 표시 (truncate 제거)
- 한 줄 상태 요약: 진행중 0건일 때 "대기 중"으로 표시
- Milestone 표시 순서: 마지막 완료 → 현재 → 다음
- 분석 대상: 상세설계 + Track 할당된 ticket만 (상위기획 제외)
- Excel 날짜: cellDates:true + serial 보정 제거 (SheetJS가 이미 보정)
- 점검 지연(inspection_after_end) 경고 삭제 (계획종료일과 점검일은 별개 개념)
- 단계 역전 메시지: order 번호 → Milestone 이름으로 표시 (예: "Flow Revise" 미완료, "SB v0.2" 최종완료)
- 담당자 일정 중복 UI 고도화: JSON 메타데이터, 담당자별 그룹핑, 상대 ticket만 표시
- 업무 ID 목록: 페이지네이션 제거 → 세로 스크롤(600px) + 헤더 고정(sticky)
- Excel 날짜: cellDates:true + serial 보정(serial-1) 제거 (SheetJS가 이미 보정)

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3"] },
    { "id": 2, "tasks": ["1.4"] },
    { "id": 3, "tasks": ["1.5", "1.6"] },
    { "id": 4, "tasks": ["1.7"] },
    { "id": 5, "tasks": ["1.8"] },
    { "id": 6, "tasks": ["1.9"] },
    { "id": 7, "tasks": ["2.1", "2.2"] },
    { "id": 8, "tasks": ["2.3"] },
    { "id": 9, "tasks": ["2.4", "2.5", "2.6"] },
    { "id": 10, "tasks": ["2.7"] },
    { "id": 11, "tasks": ["3.1", "3.2", "3.3", "3.4"] },
    { "id": 12, "tasks": ["3.5", "3.6"] },
    { "id": 13, "tasks": ["3.7"] },
    { "id": 14, "tasks": ["4.1", "4.2"] },
    { "id": 15, "tasks": ["4.3"] },
    { "id": 16, "tasks": ["4.4"] },
    { "id": 17, "tasks": ["4.5"] }
  ]
}
```
