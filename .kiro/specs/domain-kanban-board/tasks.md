# Implementation Plan: 도메인 칸반보드

## 개요

기존 Assignee Workload Analyzer에 "도메인 칸반보드" 탭을 추가한다. 기존 SBF 분석 데이터를 재사용하며, CSS flex 기반으로 칸반보드를 직접 구현한다.

## Tasks

- [ ] 1. 탭 등록 및 기본 구조
  - [ ] 1.1 탭 추가
    - TabNavigation.tsx에 '도메인 칸반보드' 탭 추가 (SBF 업무 ID 분석 다음)
    - App.tsx에 lazy import 및 라우팅
    - FilterPanel에서 해당 탭 필터 비활성화 (칸반 자체 필터 사용)
    - _Requirements: 1.1_

  - [ ] 1.2 DomainKanbanView 기본 뷰
    - SbfAnalysisContext에서 taskIdGroups 가져오기
    - 도메인 기준 그룹핑 (useMemo)
    - 도메인 번호순 정렬
    - Empty state
    - _Requirements: 2.1, 2.2, 5.3_

- [ ] 2. 칸반보드 핵심 구현
  - [ ] 2.1 칸반 컬럼 정의 및 카드 배치 로직
    - KANBAN_COLUMNS 상수 정의
    - getColumnForTicket() 함수 (Milestone → 컬럼 매핑)
    - Revise 매핑 로직
    - _Requirements: 3.1, 3.2, 3.3_

  - [ ] 2.2 DomainKanbanSection 컴포넌트
    - 도메인 헤더 (이름 + ticket 수 + 접기/펼치기)
    - 9개 컬럼 flex 레이아웃
    - 가로 스크롤
    - 접힌 상태에서 카드 렌더링 스킵
    - _Requirements: 5.1, 5.2, 7.1, 7.3_

  - [ ] 2.3 KanbanColumn 컴포넌트
    - 컬럼 헤더 (이름 + 카드 수)
    - 카드 목록 (세로 쌓기)
    - 최소 너비 150px
    - _Requirements: 3.1_

  - [ ] 2.4 KanbanCard 컴포넌트
    - 기본 표시: Jira Key + 업무 ID
    - 회색 계열 스타일
    - Revise 뱃지
    - _Requirements: 4.1, 4.2_

- [ ] 3. 상호작용
  - [ ] 3.1 카드 선택 및 세부 정보
    - 카드 클릭 시 세부 정보 표시 (팝업 또는 하단 패널)
    - 요약, 담당자, 일정, 상태, Track 표시
    - 외부 클릭 시 닫기
    - _Requirements: 4.3_

  - [ ] 3.2 필터 구현
    - WBS 담당자 필터
    - SKT/B 담당자 필터
    - 업무 ID 필터
    - 요약 내용 검색
    - 필터 초기화
    - _Requirements: 6.1_

- [ ] 4. 완성도
  - [ ] 4.1 성능 최적화
    - 접힌 도메인 lazy 렌더링
    - useMemo 활용
    - _Requirements: 7.3_

  - [ ] 4.2 빌드 및 테스트 확인
    - tsc 빌드 통과
    - 기존 테스트 회귀 없음
    - 기존 탭 동작 확인

## Notes

- 외부 칸반 라이브러리 사용하지 않음 (CSS flex/grid + Tailwind 직접 구현)
- SbfAnalysisContext의 taskIdGroups 재사용 (추가 데이터 모델 불필요)
- 읽기 전용 (드래그앤드롭 없음)
- Revise는 별도 컬럼이 아닌 이전 컬럼에 뱃지 표시

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1"] },
    { "id": 3, "tasks": ["2.2", "2.3", "2.4"] },
    { "id": 4, "tasks": ["3.1", "3.2"] },
    { "id": 5, "tasks": ["4.1", "4.2"] }
  ]
}
```
