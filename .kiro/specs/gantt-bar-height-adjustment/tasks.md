# Implementation Plan: 간트 막대 높이 축소 (Gantt Bar Height Adjustment)

## Overview

이 계획은 `GanttBar.tsx`의 `BAR_HEIGHT` 상수를 40 → 24로 축소하고 milestone 이름 span에 `text-sm`을 추가하는 단일 파일 변경을 중심으로 한다. `TimelineRows.tsx`는 코드 변경 없이 상수를 자동 반영하므로, 이를 검증하는 예제 기반 단위/DOM 테스트를 추가한다. Status_Badge span은 어떤 변경도 하지 않는다(폰트/패딩/색상/텍스트/leading 불변). 설계상 PBT는 부적합하여 생략하고, 예제 기반 단위/DOM 테스트와 기존 스위트 회귀 확인으로 검증한다.

## Tasks

- [ ] 1. GanttBar 높이 상수 및 이름 텍스트 클래스 조정
  - [ ] 1.1 `BAR_HEIGHT` 상수를 40에서 24로 변경
    - `src/components/views/timeline/GanttBar.tsx`의 `export const BAR_HEIGHT = 40;`을 `export const BAR_HEIGHT = 24;`로 변경 (배지 실측 약 22px + 2px = 24px, 요구 범위 24~25px 하한)
    - `LANE_GAP = 6`은 변경하지 않음
    - 막대 컨테이너 div의 `flex items-center gap-1.5 overflow-hidden`, 인라인 `style={{ ..., height: BAR_HEIGHT }}`는 그대로 유지하여 24px 렌더링과 세로 중앙 정렬을 보장
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 4.1_

  - [ ] 1.2 Milestone 이름 span에 `text-sm` 클래스 추가
    - `src/components/views/timeline/GanttBar.tsx`의 `<span className="truncate">{bar.ticket.milestone.standardName}</span>`을 `<span className="truncate text-sm">...`로 변경하여 24px 컨테이너 내 세로 잘림 방지 (text-sm line-height 20px)
    - `truncate` 유지로 가로 오버플로 말줄임 처리 계속 보장
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [ ] 1.3 Status_Badge span 불변 보존 확인
    - 배지 span의 `shrink-0 rounded px-1.5 py-0.5 text-sm font-semibold leading-tight ${getStatusBadgeStyle(status)}` 클래스, 텍스트(`{status}`), `getStatusBadgeStyle` 호출을 어떤 변경도 하지 않고 현재 코드 그대로 유지 (배지 미변경 제약)
    - 이 하위 작업은 1.1/1.2 편집 시 배지 관련 코드가 수정되지 않았음을 코드 diff로 확인하는 검토 단계
    - _Requirements: 1.1, 2.1, 2.2, 2.4_

- [ ] 2. GanttBar 단위/DOM 테스트 작성
  - [ ]* 2.1 상수값 검증 테스트
    - `GanttBar`에서 `BAR_HEIGHT === 24`, `LANE_GAP === 6` 단언
    - _Requirements: 1.2, 4.1_

  - [ ]* 2.2 막대 높이 렌더링 테스트
    - 대표 티켓으로 `GanttBar`를 렌더링하고 컨테이너 인라인 `style.height`가 `24px`인지 확인
    - _Requirements: 1.3_

  - [ ]* 2.3 배지 표시 방식 유지 테스트
    - 배지 span이 `text-sm`, `py-0.5`, `px-1.5`, `leading-tight`, `font-semibold`와 `getStatusBadgeStyle` 반환 색상 클래스를 포함하고, 상태 텍스트(예: "최종완료")가 잘림 없이 전체 표시되는지 확인 (배지 미변경 제약 검증)
    - _Requirements: 2.1, 2.2, 2.3_

  - [ ]* 2.4 정의되지 않은 상태값 폴백 테스트
    - 알 수 없는 상태값 티켓 렌더링 시 배지가 기본 색상(`bg-gray-100 text-gray-500`)을 적용하고 전달 텍스트를 잘림 없이 표시하는지 확인
    - _Requirements: 2.4_

  - [ ]* 2.5 이름 텍스트 클래스 및 빈 이름 처리 테스트
    - milestone 이름 span이 `truncate`와 `text-sm`을 가지고 이름 텍스트가 렌더링되는지 확인
    - `standardName`이 빈 문자열인 티켓 렌더링 시 배지는 표시되고 이름 영역은 비어 있는지 확인
    - _Requirements: 3.1, 3.3, 3.4_

- [ ] 3. TimelineRows 상수 자동 반영 테스트 작성
  - [ ]* 3.1 행 높이·좌우 정렬 일관성 테스트
    - `TaskIdRowView`를 렌더링하여 좌측 고정 셀 높이와 우측 Lane 영역 높이가 동일하고 `laneCountClamped * (24 + 6)` 공식과 일치하는지 확인
    - laneCount가 1인 경우에도 clamp되어 `2 * 30 = 60px`인지 검증
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [ ]* 3.2 레인 배치 top 테스트
    - 겹치는 막대 두 개가 서로 다른 lane에 배치될 때 두 번째 막대의 `top`이 `1 * (24 + 6) = 30px`인지 확인
    - _Requirements: 4.5_

- [ ] 4. 회귀 확인 및 최종 검증
  - [ ] 4.1 기존 테스트 스위트 회귀 실행
    - 기존 `src/components/views/__tests__/MilestoneTimelineView.test.tsx`를 포함한 전체 테스트 스위트를 단일 실행 모드로 재실행하여 회귀가 없는지 확인 (예: `npm run test -- --run` 또는 `vitest --run`, 워치 모드 금지)
    - 실패 발생 시 원인을 진단하고 수정
    - _Requirements: 1.1, 2.1, 2.2, 4.1, 4.3_

- [ ] 5. Checkpoint - 모든 테스트 통과 확인
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- `*`로 표시된 하위 작업은 선택 사항이며 빠른 MVP를 위해 건너뛸 수 있다.
- 각 작업은 추적성을 위해 특정 요구사항 절을 참조한다.
- Status_Badge(배지) 관련 코드(폰트/패딩/색상/텍스트/leading, `getStatusBadgeStyle`)는 어떤 작업에서도 변경하지 않는다.
- 설계에 Correctness Properties 섹션이 없고(단일 상수 + CSS 클래스 변경) PBT가 부적합하므로 속성 기반 테스트 없이 예제 기반 단위/DOM 테스트만 포함한다.
- 상하 여백 축소·세로 정렬 같은 미세 시각 결과는 자동 단언이 어려워 브라우저 육안 확인으로 보완한다(자동 코딩 작업 대상 아님).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["2.1", "2.2", "2.3", "2.4", "2.5", "3.1", "3.2"] },
    { "id": 4, "tasks": ["4.1"] }
  ]
}
```
