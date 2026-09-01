# Design Document

## Overview

이 기능은 Milestone Timeline 화면의 간트 막대(`GanttBar`) 높이를 현재 40px(`BAR_HEIGHT`)에서 분석상태 배지(Status_Badge) 실측 높이(약 22px)에 근접한 24px로 축소한다. 목표는 배지가 막대를 거의 꽉 채우도록 하여 상하 여백을 줄이고 세로 공간 효율과 가독성을 높이는 것이다.

핵심 설계 원칙:

1. **단일 상수 변경으로 연동 자동화** — `BAR_HEIGHT`는 `GanttBar`와 `TimelineRows`가 막대 높이, 행 높이(`laneCount * (BAR_HEIGHT + LANE_GAP)`), 레인 배치(`top = laneIndex * (BAR_HEIGHT + LANE_GAP)`), 좌우 정렬 계산에 공유하는 상수다. 따라서 상수값만 바꾸면 관련 계산이 자동으로 일관되게 재계산된다. 별도 로직 변경은 없고 검증만 필요하다.
2. **배지 불변** — Status_Badge의 폰트 크기(`text-sm`), 패딩(`px-1.5 py-0.5`), 색상(`getStatusBadgeStyle`), 텍스트, `leading-tight`, `font-semibold`는 어떤 변경도 하지 않는다. 배지는 자연 높이 그대로 유지하고, 막대 컨테이너의 `flex items-center`가 세로 중앙 정렬을 보장한다.
3. **텍스트 가독성 유지** — 막대 내부 milestone 이름 텍스트가 축소된 높이(24px)에서 세로로 잘리지 않도록 폰트 크기를 조정하고, 기존 `truncate`로 가로 오버플로를 계속 방지한다.

이 설계는 요구사항 R1(막대 높이 축소), R2(배지 표시 방식 유지), R3(이름 텍스트 가독성), R4(행 높이·레인 정렬 일관성)를 모두 충족한다.

## Architecture

이 기능이 건드리는 렌더링 경로는 다음과 같다.

```mermaid
flowchart TD
    A[GanttBar.tsx] -->|export BAR_HEIGHT, LANE_GAP| B[TimelineRows.tsx]
    A -->|막대 높이 = BAR_HEIGHT| C[막대 컨테이너 div]
    C -->|flex items-center| D[Status_Badge span - 변경 없음]
    C -->|flex items-center + truncate| E[Milestone_Name_Label span]
    B -->|rowHeight = laneCountClamped * BAR_HEIGHT+LANE_GAP| F[좌측 고정 셀 + 우측 Lane 영역]
    B -->|top = laneIndex * BAR_HEIGHT+LANE_GAP| A
```

변경 지점은 사실상 `GanttBar.tsx` 한 파일에 집중된다.

- `BAR_HEIGHT` 상수값: `40 → 24`
- 막대 컨테이너 및 milestone 이름 span의 텍스트 폰트 클래스 조정

`TimelineRows.tsx`는 `BAR_HEIGHT`/`LANE_GAP`를 import하여 사용하므로 코드 수정 없이 새 값을 그대로 반영한다. 레이아웃 계산의 순수 함수(`packLanes`, `dateToX`, `durationToWidth`)는 높이와 무관하므로 영향받지 않는다.

### 왜 상수 변경만으로 충분한가

`TimelineRows.tsx`의 행 높이/레인/정렬 계산은 이미 `BAR_HEIGHT`와 `LANE_GAP`를 참조하는 공식으로 작성되어 있다.

- 행 높이: `const rowHeight = laneCountClamped * (BAR_HEIGHT + LANE_GAP);`
- 좌우 동일 높이: 좌측 고정 셀과 우측 Lane 영역 모두 동일한 `rowHeight`를 `style`에 사용
- 레인 top: `GanttBar` 내부 `const top = placed.laneIndex * (BAR_HEIGHT + LANE_GAP);`
- laneCount clamp: `const laneCountClamped = Math.max(laneCount, 2);`

이 공식들은 `BAR_HEIGHT`를 변수로 참조하므로, 상수만 바꾸면 R4의 모든 인수 조건(행 높이 재계산, 좌우 0px 오차, laneIndex 배치, laneCount 최소 2)이 자동으로 유지된다.

## Components and Interfaces

### GanttBar (`src/components/views/timeline/GanttBar.tsx`)

변경 대상 컴포넌트.

**상수**

```ts
// 변경 전
export const BAR_HEIGHT = 40;
// 변경 후: 배지 실측 높이(약 22px) + 2px = 24px (R1.2, 24~25px 범위)
export const BAR_HEIGHT = 24;

// 변경 없음
export const LANE_GAP = 6;
```

`BAR_HEIGHT = 24`는 요구사항 R1.2가 정의한 "STATUS_BADGE_HEIGHT(약 22px) + 2~3px = 24~25px" 범위의 하한값이다. 24px를 선택하는 이유는 배지가 막대를 가장 꽉 채우면서도(여백 최소화) 요구 범위를 만족하기 때문이다.

**막대 컨테이너 div**

- `height: BAR_HEIGHT` (인라인 style) — 24px 렌더링 (R1.3)
- `flex items-center` — 배지와 이름을 세로 중앙 정렬 (R1.4, R2.3). `items-center`는 자식의 자연 높이를 유지한 채 교차축 중앙에 배치하므로, 배지가 막대보다 커도(R1.5) 클리핑 없이 중앙 정렬된다.
- `overflow-hidden` — 유지. 배지는 자연 높이가 막대(24px)보다 작으므로(약 22px) 클리핑되지 않고, milestone 이름의 가로 오버플로만 억제한다.
- 세로 패딩 제거 검토: 현재 `px-1.5`는 가로 패딩만 지정하므로 세로 여백에 영향 없음. 세로 패딩은 없어 24px 안에 배지(약 22px)가 1px씩 상하 여백을 두고 중앙 정렬된다 (R1.4: 상하 여백 차이 1px 이하 충족).

**Status_Badge span (변경 없음, R2.1/R2.2)**

```tsx
<span
  className={`shrink-0 rounded px-1.5 py-0.5 text-sm font-semibold leading-tight ${getStatusBadgeStyle(status)}`}
>
  {status}
</span>
```

폰트, 패딩, 색상, 텍스트, leading을 현재 코드 그대로 유지한다. `getStatusBadgeStyle`도 수정하지 않으므로 정의되지 않은 상태값에 대한 기본 색상 폴백(`default: 'bg-gray-100 text-gray-500'`)도 그대로 유지된다 (R2.4).

**Milestone_Name_Label span (폰트 조정, R3)**

```tsx
// 변경 전: text-base(16px)
<span className="truncate">{bar.ticket.milestone.standardName}</span>
// 변경 후: text-sm(14px)로 축소하여 24px 컨테이너 내 세로 잘림 방지
<span className="truncate text-sm">{bar.ticket.milestone.standardName}</span>
```

- 컨테이너 텍스트 기본 클래스가 현재 `text-base`(16px)이므로 이름 span에 명시적으로 `text-sm`(14px)를 지정해 축소된 높이에 맞춘다. `text-sm`의 line-height는 20px로 24px 컨테이너 세로 가용 높이 안에 완전히 포함된다 (R3.1, R3.2: 12~16px 범위 내).
- `truncate`는 유지 — 가로 폭 초과 시 말줄임 처리 (R3.3).
- 빈 문자열/미존재 이름의 경우 span은 렌더링되지만 내용이 없어 폭이 0에 수렴한다. 배지는 `shrink-0`로 항상 표시되므로 이름 없이 배지만 보인다 (R3.4).

> 참고: 배지 텍스트(`text-sm`)와 이름 텍스트를 동일한 `text-sm`으로 맞추면 두 요소의 세로 리듬이 일관되고, 컨테이너의 기본 `text-base`가 남아 있어도 이름 span의 명시적 클래스가 우선 적용된다.

### TimelineRows (`src/components/views/timeline/TimelineRows.tsx`)

**코드 변경 없음.** `import { GanttBar, BAR_HEIGHT, LANE_GAP } from './GanttBar';`를 통해 새 상수값을 자동 반영한다. `TaskIdRowView`의 다음 계산이 새 `BAR_HEIGHT=24`로 재평가된다.

- `rowHeight = laneCountClamped * (BAR_HEIGHT + LANE_GAP)` → `laneCountClamped * 30`
- 좌측 고정 셀과 우측 Lane 영역이 동일한 `rowHeight`를 사용하여 0px 오차 정렬 유지 (R4.3, R4.4)
- `laneCountClamped = Math.max(laneCount, 2)` 유지 (R4.2)

### 영향 없는 모듈

- `src/core/sbf/milestoneColors.ts` (`getStatusBadgeStyle`, `getBarColorClass`): 변경 없음
- `src/core/sbf/timelineLayout.ts` (`packLanes`, `dateToX`, `durationToWidth`, `PlacedBar`): 높이와 무관한 순수 레이아웃 로직, 변경 없음

## Data Models

이 기능은 새로운 데이터 모델을 도입하지 않는다. 기존 타입을 그대로 사용한다.

- `PlacedBar { bar: TimelineBar; laneIndex: number }` — 레인 배치 결과. `laneIndex`가 `top` 계산에 사용된다.
- `TimelineBar` — 막대 렌더링 소스(ticket, columnId, start/end, isRevise 등).
- `SbfTicket.sbfAnalysisStatus` — 배지 텍스트/색상 결정.

변경되는 유일한 "값"은 모듈 레벨 상수 `BAR_HEIGHT`(number)다.

| 상수 | 이전 값 | 새 값 | 근거 |
| --- | --- | --- | --- |
| `BAR_HEIGHT` | 40 | 24 | 배지 실측 약 22px + 2px (R1.2 범위 24~25px 하한) |
| `LANE_GAP` | 6 | 6 (유지) | R4.1이 6px 사용을 명시 |

## Error Handling

이 기능은 순수 렌더링/스타일 변경이므로 런타임 오류 경로가 사실상 없다. 다만 요구사항에 명시된 방어적 동작을 다음과 같이 보장한다.

- **정의되지 않은 상태값** (R2.4): `getStatusBadgeStyle`을 수정하지 않으므로 알 수 없는 상태값은 기존 `default` 분기(`bg-gray-100 text-gray-500`)로 폴백되고, 전달된 텍스트가 배지에 그대로 표시된다.
- **배지 자연 높이가 막대 높이 초과** (R1.5): 컨테이너의 `flex items-center`가 자식을 클리핑 없이 세로 중앙에 배치한다. `overflow-hidden`은 가로 방향 이름 말줄임에만 실질적으로 작용하고, 배지는 `shrink-0`이며 높이 제약을 받지 않아 클리핑되지 않는다. 막대 자체 높이는 `BAR_HEIGHT`로 고정 유지된다.
- **빈/미존재 이름** (R3.4): 이름 문자열이 비면 이름 span의 폭이 0에 수렴하고 배지만 표시된다. `gap-1.5`의 간격은 남을 수 있으나 표시상 배지만 보이는 결과가 된다.
- **레인 배치 경계** (R4.5): `packLanes`가 `laneIndex`를 0..laneCount-1로 산출하고 `top = laneIndex * (BAR_HEIGHT + LANE_GAP)`로 막대를 겹치지 않게 배치한다. 이 로직은 변경되지 않는다.

## Testing Strategy

### PBT 적용성 판단

이 기능은 **UI 렌더링·레이아웃 변경**이며, "모든 입력 X에 대해 속성 P(X)가 성립한다"는 형태의 의미 있는 보편 속성을 세우기 어렵다. 실제 변경은 (1) 모듈 상수값 하나(`BAR_HEIGHT: 40 → 24`)와 (2) Tailwind 클래스 문자열 조정(이름 span에 `text-sm` 추가)뿐이다. 레인 배치·행 높이의 수학적 로직은 이미 순수 함수(`packLanes`)에 있고 이번 변경 대상이 아니다.

따라서 워크플로 지침에 따라 **속성 기반 테스트(PBT)와 Correctness Properties 섹션을 생략**하고, 예제 기반 단위 테스트와 스냅샷/DOM 검증으로 대체한다. PBT가 부적합한 이유는 다음과 같다.

- 상수값·CSS 클래스 변경은 입력에 따라 동작이 달라지지 않는다(고정 렌더링).
- 100회 반복 실행이 2~3개 예제보다 더 많은 버그를 찾지 못한다.
- 검증 대상이 "특정 값/특정 클래스가 존재하는가"라는 구체적 사실이다.

### 단위 / DOM 테스트 (React Testing Library + Vitest)

기존 `src/components/views/__tests__/MilestoneTimelineView.test.tsx`는 `BAR_HEIGHT`나 특정 픽셀 높이에 의존하지 않음을 확인했다. 따라서 이번 변경으로 기존 테스트가 깨질 위험은 낮으며, 회귀 확인 목적으로 전체 스위트를 재실행한다.

추가로 다음 예제 기반 검증을 작성한다.

1. **상수값 검증** — `BAR_HEIGHT === 24`, `LANE_GAP === 6`을 단언한다. (R1.2, R4.1)
   - `import { BAR_HEIGHT, LANE_GAP } from '.../GanttBar'` 후 값 비교.

2. **막대 높이 렌더링** — 대표 티켓 하나로 `GanttBar`를 렌더링하고 컨테이너의 인라인 `style.height`가 `24px`인지 확인한다. (R1.3)

3. **배지 표시 방식 유지** — 렌더링된 배지 span이 `text-sm`, `py-0.5`, `px-1.5`, `leading-tight`, `font-semibold` 클래스와 `getStatusBadgeStyle` 반환 색상 클래스를 포함하고, 상태 텍스트(예: "최종완료")가 잘림 없이 전체 표시되는지 확인한다. (R2.1, R2.2, R2.3)

4. **정의되지 않은 상태값 폴백** — 알 수 없는 상태값을 가진 티켓으로 렌더링 시 배지가 기본 색상(`bg-gray-100 text-gray-500`)을 적용하고 전달 텍스트를 그대로 표시하는지 확인한다. (R2.4)

5. **이름 텍스트 클래스** — milestone 이름 span이 `truncate`와 `text-sm`을 가지는지, 이름 텍스트가 렌더링되는지 확인한다. (R3.1, R3.3)

6. **빈 이름 처리** — `standardName`이 빈 문자열인 티켓 렌더링 시 배지는 표시되고 이름 영역은 비어 있는지 확인한다. (R3.4)

7. **행 높이·좌우 정렬 일관성** — `TaskIdRowView`를 렌더링하여 좌측 고정 셀 높이와 우측 Lane 영역 높이가 동일하고 `laneCountClamped * (24 + 6)` 공식과 일치하는지 확인한다. laneCount가 1인 경우에도 clamp되어 `2 * 30 = 60px`인지 검증한다. (R4.1, R4.2, R4.3)

8. **레인 배치 top** — 겹치는 막대 두 개가 서로 다른 lane에 배치될 때 두 번째 막대의 `top`이 `1 * (24 + 6) = 30px`인지 확인한다. (R4.5)

### 회귀/시각 검증

- 기존 `MilestoneTimelineView.test.tsx` 스위트 전체 재실행으로 회귀 없음을 확인한다.
- 상하 여백 축소·세로 정렬 같은 시각적 결과는 자동 단언이 어려우므로, 축소된 막대에서 배지가 세로 중앙에 오고 이름이 세로로 잘리지 않는지 개발자가 브라우저에서 육안 확인한다(R1.4, R3.1의 미세 시각 부분).

### 테스트 실행

- 단위/DOM 테스트: 워치 모드가 아닌 단일 실행으로 수행한다 (예: `npm run test -- --run` 또는 `vitest --run`). 워치 모드는 실행을 블로킹하므로 사용하지 않는다.
