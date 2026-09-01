# Requirements Document

## Introduction

Milestone Timeline 화면의 간트 막대(Gantt bar)는 현재 40px 고정 높이(`BAR_HEIGHT`)로 렌더링된다. 막대 내부에 표시되는 분석상태 배지(예: "최종완료")의 실제 높이는 약 21~22px에 불과해, 막대가 배지 대비 지나치게 두툼하고 상하 여백이 과도하다. 이 기능은 간트 막대 높이를 분석상태 배지 높이에 근접(배지 높이 + 2~3px)하도록 축소하여, 배지가 막대를 거의 꽉 채우게 함으로써 가독성과 세로 공간 효율을 높이는 것을 목표로 한다.

`BAR_HEIGHT`는 `GanttBar`와 `TimelineRows`가 행 높이·레인 배치·세로 정렬 계산에 공유하는 상수이므로, 높이 축소 시 이들 계산이 일관되게 유지되어야 한다. 또한 막대 안의 milestone 이름 텍스트가 축소된 높이에서 잘리거나 세로로 빠듯해지지 않아야 한다.

Status_Badge(상태 배지)는 현재 표시 방식(폰트 크기, 패딩, 색상, 텍스트, leading 등)을 그대로 유지하며, 이 기능은 배지에 어떤 변경도 가하지 않는다. 이 기능이 조정하는 대상은 오직 Gantt bar 자체의 높이와 그에 연동되는 행 높이·레인 정렬뿐이다.

## Glossary

- **Milestone_Timeline**: 업무 ID별 milestone 일정을 간트 형태로 표시하는 타임라인 화면.
- **Gantt_Bar**: 하나의 milestone 티켓을 나타내는 간트 막대. `GanttBar` 컴포넌트가 렌더링하며 높이는 `BAR_HEIGHT` 상수로 결정된다.
- **Status_Badge**: 간트 막대 내부에 표시되는 분석상태(예: 최종완료/진행중/대기/제외 등) 뱃지. `getStatusBadgeStyle`로 색상이 결정되고 폰트·패딩 기반으로 높이가 정해진다.
- **BAR_HEIGHT**: 간트 막대 한 개의 높이(px)를 정의하는 공유 상수. 현재 값은 40.
- **STATUS_BADGE_HEIGHT**: 현재 Status_Badge의 폰트·패딩(text-sm + py-0.5 + leading-tight)으로 결정되는 실측 렌더링 높이(약 22px)를 BAR_HEIGHT 산정의 기준값으로 참조하는 값. 배지 자체를 픽셀 고정 높이로 바꾸는 상수가 아니다.
- **LANE_GAP**: 레인(가로 줄) 사이 세로 간격(px) 공유 상수. 현재 값은 6.
- **Lane**: 같은 업무 ID 행 안에서 겹치는 막대를 세로로 분리 배치하는 가로 줄. 행 높이는 `laneCount * (BAR_HEIGHT + LANE_GAP)`으로 계산된다.
- **Milestone_Name_Label**: 간트 막대 내부에 배지 옆으로 표시되는 milestone 표준 이름 텍스트.

## Requirements

### Requirement 1: 간트 막대 높이 축소

**User Story:** As a Milestone Timeline을 보는 사용자, I want 간트 막대 높이가 상태 배지 높이에 근접하도록 축소되기를, so that 막대의 불필요한 상하 여백이 줄고 세로 공간이 효율적으로 사용된다.

#### Acceptance Criteria

1. THE Milestone_Timeline SHALL Status_Badge의 표시 방식(폰트 크기, 패딩, 색상, 텍스트)을 현재 상태 그대로 유지한다.
2. THE Milestone_Timeline SHALL BAR_HEIGHT를 현재 Status_Badge의 실측 높이(약 22px, STATUS_BADGE_HEIGHT)에 2px 이상 3px 이하를 더한 값(24px 이상 25px 이하)으로 정의하며, Status_Badge 높이를 픽셀 상수로 강제하지 않는다.
3. THE Gantt_Bar SHALL 정의된 BAR_HEIGHT 값(24px 이상 25px 이하)으로 높이를 렌더링한다.
4. THE Gantt_Bar SHALL Status_Badge를 막대 내부 세로 중앙에 정렬하여, Status_Badge의 상단 여백과 하단 여백 차이가 1px 이하가 되도록 표시한다.
5. IF Status_Badge의 렌더링 높이가 BAR_HEIGHT를 초과하는 경우, THEN THE Gantt_Bar SHALL Status_Badge를 클리핑 없이 막대 세로 중앙에 정렬하여 표시하고 막대 높이는 BAR_HEIGHT를 유지한다.

### Requirement 2: 배지 표시 방식 유지

**User Story:** As a 사용자, I want 막대 높이가 줄어도 상태 배지가 현재와 동일한 방식으로 표시되기를, so that 축소 이후에도 각 막대의 분석상태를 지금과 같은 모습으로 정확히 읽을 수 있다.

#### Acceptance Criteria

1. THE Status_Badge SHALL 폰트 크기, 패딩, 텍스트("최종완료", "진행중", "대기", "제외")를 현재 코드 그대로 변경 없이 유지한다.
2. THE Status_Badge SHALL getStatusBadgeStyle이 각 상태값("최종완료", "진행중", "대기", "제외")에 대해 반환하는 색상 체계를 현재 코드 그대로 변경 없이 유지한다.
3. WHEN Gantt_Bar 높이가 축소된 상태에서 렌더링되면, THE Status_Badge SHALL 현재 표시 방식으로 결정되는 자연 높이 그대로 막대 내부 세로 중앙에 정렬하여 배지 텍스트 전체를 잘림 없이 표시한다.
4. IF getStatusBadgeStyle에 정의되지 않은 상태값이 전달되면, THEN THE Status_Badge SHALL 현재 동작과 동일하게 기본 색상 체계를 적용하고 전달된 상태 텍스트를 잘림 없이 표시한다.

### Requirement 3: Milestone 이름 텍스트 가독성 유지

**User Story:** As a 사용자, I want 막대 높이가 줄어도 milestone 이름이 세로로 잘리지 않고 읽히기를, so that 어떤 milestone인지 식별할 수 있다.

#### Acceptance Criteria

1. WHILE Gantt_Bar 높이가 24px에서 25px 범위로 축소된 상태인 동안, THE Milestone_Name_Label SHALL milestone 이름 텍스트를 한 줄로, 텍스트의 상단과 하단이 세로 방향으로 잘리지 않게(글자 전체 높이가 Gantt_Bar 내부 세로 여백 안에 완전히 포함되도록) 표시한다.
2. WHERE 축소된 Gantt_Bar 높이(24px에서 25px)에서 폰트 크기 16px로 렌더링한 Milestone_Name_Label의 글자 전체 높이가 Gantt_Bar 내부 세로 가용 높이를 초과하는 경우, THE Milestone_Timeline SHALL Milestone_Name_Label의 폰트 크기를 글자 전체 높이가 Gantt_Bar 내부 세로 가용 높이 이하가 되는 값(12px 이상 16px 이하 범위 내)으로 조정한다.
3. WHEN Milestone_Name_Label 텍스트의 렌더링된 가로 폭이 Gantt_Bar의 텍스트 표시 영역 가로 폭을 초과하는 경우, THE Gantt_Bar SHALL 초과분을 말줄임(truncate, 말줄임 표시 포함) 처리하여 텍스트를 텍스트 표시 영역 가로 폭 이내로 유지하고 가로 오버플로가 발생하지 않게 한다.
4. IF Milestone_Name_Label 텍스트가 빈 문자열이거나 존재하지 않는 경우, THEN THE Gantt_Bar SHALL 이름 텍스트 없이 배지만 표시하고 텍스트 영역을 축소 또는 생략한다.

### Requirement 4: 행 높이 및 레인 정렬 일관성 유지

**User Story:** As a 사용자, I want 막대 높이 변경 후에도 행 높이와 레인 배치가 어긋나지 않기를, so that 타임라인의 좌측 고정 셀과 우측 막대 영역 정렬이 유지된다.

#### Acceptance Criteria

1. WHEN Gantt_Bar 의 BAR_HEIGHT 값이 변경되는 경우, THE Milestone_Timeline SHALL 각 업무 ID 행의 높이를 laneCount * (BAR_HEIGHT + LANE_GAP) 공식으로 재계산하며, 이때 LANE_GAP 은 6 픽셀을 사용한다.
2. THE Milestone_Timeline SHALL 행 높이 계산에 사용하는 laneCount 를 최소 2 로 clamp 하여, laneCount 가 2 미만인 경우에도 2 를 적용한다.
3. WHEN 행 높이가 재계산되는 경우, THE Milestone_Timeline SHALL 좌측 고정 셀 높이와 우측 Lane 영역 높이를 동일한 픽셀 값(오차 0 픽셀)으로 설정한다.
4. IF 좌측 고정 셀 높이와 우측 Lane 영역 높이가 서로 다른 픽셀 값을 갖게 되는 경우, THEN THE Milestone_Timeline SHALL 두 값 중 laneCount * (BAR_HEIGHT + LANE_GAP) 공식으로 산출된 값으로 양쪽을 재동기화한다.
5. WHEN 한 업무 ID 행에 여러 Lane 이 배치되는 경우, THE Milestone_Timeline SHALL laneIndex 가 0 부터 laneCount - 1 범위인 각 Gantt_Bar 를 laneIndex * (BAR_HEIGHT + LANE_GAP) 위치(top)에 배치하여 서로 겹치지 않도록 한다.
