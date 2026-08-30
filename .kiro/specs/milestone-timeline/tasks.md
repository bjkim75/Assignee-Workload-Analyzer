# Implementation Plan: Milestone Timeline

## Overview

WBS 분석 결과(`SbfAnalysisContext.taskIdGroups`)를 간트차트 타임라인으로 시각화하는 신규 탭을 구현한다. 구현은 의존성 순서를 따른다: 공용 색상 모듈(`milestoneColors`) 추출 → 순수 레이아웃 로직(`timelineLayout`) → 속성/단위 테스트 → 하위 UI 컴포넌트 → 메인 뷰 → 탭 등록/앱 통합 → 통합 검증. 각 작업은 이전 작업 위에 점진적으로 쌓이며, 완료 후 `npx tsc --noEmit`(타입 검사)과 `npx vitest run`(테스트)으로 검증할 수 있도록 구성한다. 외부 간트/차트 라이브러리는 추가하지 않고 CSS + Tailwind + absolute positioning으로 구현한다.

## Tasks

- [x] 1. 공용 색상 모듈(milestoneColors) 추출 및 칸반 리팩터링
  - [x] 1.1 `src/core/sbf/milestoneColors.ts` 신규 작성
    - `MILESTONE_TO_COLUMN`(Flow 초안/상세/상세보완, SB v0.2/v0.8/v1.0, Figma → 논리 컬럼 id), `REVISE_MAPPING`(Flow/SB/Figma Revise → 컬럼 id)을 `DomainKanbanView.tsx`에서 추출/이동
    - `ColumnResolution` 인터페이스(`columnId`, `isRevise`) 정의
    - `resolveColumn(standardName, fallbackStatus)`(기존 `getColumnForTicket` 로직 이동), `getBarColorClass(columnId)`(막대 배경/테두리 Tailwind 클래스), `getColumnHeaderBg(columnId)`(기존 헤더 색상 이동) 구현
    - 칸반 코드의 실제 색상 체계(waiting=회색, flow_*=보라, sb_*=주황, figma=초록)를 단일 진실 소스로 채택
    - _Requirements: 6.2_
  - [x] 1.2 `src/components/views/DomainKanbanView.tsx`를 milestoneColors 사용하도록 리팩터링
    - 하드코딩된 `MILESTONE_TO_COLUMN`, `REVISE_MAPPING`, `getColumnForTicket`, `getColumnHeaderBg`, `getCardActiveBorderColor` 제거하고 `milestoneColors`에서 import
    - 색상 하드코딩 중복 제거, 칸반 렌더/컬럼 매핑 동작 회귀 없어야 함
    - _Requirements: 6.2_
  - [x]* 1.3 milestoneColors 회귀 테스트 작성
    - `resolveColumn`이 기존 `getColumnForTicket`과 동일 결과를 내는지 대표 milestone/상태 조합으로 검증
    - `getBarColorClass`/`getColumnHeaderBg`가 칸반 색상 체계와 일치하는지 검증
    - _Requirements: 6.2_

- [x] 2. 순수 로직 모듈(timelineLayout) 타입 및 날짜 유틸 정의
  - [x] 2.1 `src/core/sbf/timelineLayout.ts` 타입 및 상수 정의
    - 타입 정의: `TimelineBar`, `TaskIdRow`, `DomainGroup`, `TrackGroup`, `TimelineTree`, `TimeUnit`, `TimeScale`, `TimelineTick`, `TimelineFilter`, `BadgeKind`, `PlacedBar`, `TooltipModel`
    - 상수: `PADDING_DAYS=3`, `PX_PER_DAY_WEEK=12`, `PX_PER_DAY_MONTH=4`
    - `SbfTicket`, `TaskIdGroup`을 `./types`에서 import
    - _Requirements: 2.1, 3.1, 5.2_
  - [x] 2.2 날짜 파싱/계산 내부 유틸 구현
    - `parseLocalDate(s)`: 'YYYY-MM-DD'를 `new Date(y, m-1, d)`로 로컬 자정 파싱(UTC 하루 밀림 방지). `Date.parse('YYYY-MM-DD')` 금지
    - `startOfDay`, `addDays`, `addMonths`, `startOfWeek`(월요일), `startOfMonth`, `durationInDays`, `formatMD`, `formatYM` 구현
    - 표시 값은 원본 문자열 사용, 이 유틸은 픽셀 계산 전용(날짜 원본 보존 원칙)
    - _Requirements: 6.1, 12.1_

- [x] 3. timelineLayout 필터/유효성/뱃지 순수 함수 구현
  - [x] 3.1 `hasValidPlanDates`, `classifyBadge` 구현
    - `hasValidPlanDates(t)`: `planStartDate`/`planEndDate` 둘 다 존재하고 `start <= end`('YYYY-MM-DD' 문자열 사전순 비교), Invalid Date 방어
    - `classifyBadge(t)`: Revise 계열(Flow/SB/Figma Revise)→`'review'`, 그 외 originalStatus '제외'→`'move'`, 아니면 null
    - _Requirements: 6.1, 8.2_
  - [x] 3.2 `applyTimelineFilter` 구현
    - WBS 담당자, SKT/B 담당자, 업무 ID(부분일치) 필터 술어(칸반 matchesFilter 패턴 재사용)
    - 모든 필터 필드가 비면 입력 전체 반환(항등)
    - _Requirements: 10.1_
  - [x]* 3.3 필터/유효성/뱃지 속성 및 단위 테스트 작성
    - **Property 9: 다중 Track 뱃지 분류는 규칙을 따른다** — `classifyBadge`가 Revise→review, 제외→move, 그 외 null (fast-check, 최소 100회) _Property 9_ _Requirements: 8.2_
    - **Property 10: 필터 결과는 필터 조건을 만족한다** — `applyTimelineFilter` 결과가 조건을 만족하고 빈 필터는 항등 (fast-check, 최소 100회) _Property 10_ _Requirements: 10.1_
    - 단위: `hasValidPlanDates`의 null/`start>end`/`start==end` 경계 케이스
    - _Requirements: 6.1, 8.2, 10.1_

- [x] 4. timelineLayout 계층 변환 및 Track 기간 구현
  - [x] 4.1 `buildTimelineHierarchy`, `computeTrackPeriod` 구현
    - 그룹의 티켓을 Track별로 분할하여 한 업무 ID가 여러 Track이면 Track마다 행 생성(다중 Track 중복 행)
    - `hasValidPlanDates` 통과 티켓만 `TimelineBar`로 변환(`resolveColumn`으로 columnId/isRevise, `classifyBadge`로 badge)
    - `currentMilestone`은 `TaskIdGroup` 기존 판정값 재사용
    - 정렬: Track명 `localeCompare('ko')` 오름차순 '미지정' 뒤, 도메인 번호 순 '미지정' 뒤, 업무 ID `localeCompare('ko')`
    - `groupByDomain=false`면 `'__flat__'` 그룹에 평면 행, `rows`에 전체 행 노출
    - `computeTrackPeriod(rows)`: 유효 막대의 min start ~ max end, 없으면 null
    - domain/track 빈 값은 '미지정'으로 정규화
    - _Requirements: 2.2, 3.1, 3.2, 3.3, 3.4, 4.2, 8.1_
  - [x]* 4.2 계층/기간 속성 테스트 작성
    - **Property 1: 계층 변환은 유효 막대 행을 보존하고 올바른 Track에 배정한다** — 각 행이 정확히 하나의 (Track,도메인) 그룹에 속하고 막대 티켓 track이 행 track과 일치, 도메인 내 업무 ID 오름차순 (fast-check, 최소 100회) _Property 1_ _Requirements: 3.1, 8.1_
    - **Property 2: 분과 그룹 토글은 표시 행 수를 보존한다** — `groupByDomain` true/false 트리의 리프 행 총수 동일 (fast-check, 최소 100회) _Property 2_ _Requirements: 3.4_
    - **Property 3: Track 기간은 유효 날짜의 최소/최대와 일치한다** — `computeTrackPeriod` non-null이면 min start/max end 일치, 유효 막대 없으면 null (fast-check, 최소 100회) _Property 3_ _Requirements: 3.2_
    - 단위: '미지정' Track/도메인 맨 뒤 정렬, 도메인 번호 순 정렬
    - _Requirements: 3.1, 3.2, 3.4, 8.1_

- [x] 5. timelineLayout 스케일/좌표/눈금/오늘선 구현
  - [x] 5.1 `computeTimeScale`, `dateToX`, `durationToWidth` 구현
    - `computeTimeScale(tree, unit)`: 전체 막대 min start~max end에 `PADDING_DAYS` 좌우 패딩, `pxPerDay`(주=12/월=4), `ticks`, `totalWidth` 산출. 유효 막대 전무 시 빈 스케일 반환
    - `dateToX(date, scale)`: `durationInDays(rangeStart, date) * pxPerDay`, `dateToX(rangeStart)===0`
    - `durationToWidth(start, end, scale)`: 종료일 포함(inclusive), 최소 1일 폭 보장
    - _Requirements: 5.1, 5.2, 6.1_
  - [x] 5.2 `generateTicks`, `computeTodayMarker` 구현
    - `generateTicks`: 주 단위는 주 시작(월요일) 정렬 7일 간격 'MM/DD', 월 단위는 1일 정렬 'YYYY-MM' 라벨, date/x 순증가
    - `computeTodayMarker(today, scale)`: 범위 내면 `dateToX(today)`, 범위 밖이면 null
    - _Requirements: 5.1, 5.2, 5.4_
  - [x]* 5.3 스케일/좌표/눈금/오늘선 속성 테스트 작성
    - **Property 4: 날짜→x 매핑은 단조 증가하고 기준점이 0이다** — `d1<=d2 ⇒ dateToX(d1)<=dateToX(d2)`, `dateToX(rangeStart)===0` (fast-check, 최소 100회) _Property 4_ _Requirements: 6.1_
    - **Property 5: 기간→폭은 양수이고 종료일 포함이다** — `durationToWidth`가 `>=pxPerDay`이고 end 증가 시 단조 증가 (fast-check, 최소 100회) _Property 5_ _Requirements: 6.1_
    - **Property 6: 눈금은 오름차순이며 범위를 벗어나지 않는다** — `generateTicks` date/x 순증가, 단위 경계 정렬 (fast-check, 최소 100회) _Property 6_ _Requirements: 5.1, 5.2_
    - **Property 7: 오늘 날짜선은 범위 안에서만 표시된다** — 범위 내면 `dateToX(today)` 동일값, 범위 밖이면 null (fast-check, 최소 100회) _Property 7_ _Requirements: 5.4_
    - _Requirements: 5.1, 5.2, 5.4, 6.1_

- [x] 6. timelineLayout 레인 배치 및 툴팁 모델 구현
  - [x] 6.1 `packLanes` 구현
    - 시작일 오름차순(동률 시 종료일 오름차순) 정렬 후 greedy interval scheduling으로 겹치지 않는 첫 레인 배치, 없으면 새 레인 생성
    - `bar.start > endDate`(엄격 부등호)로 경계 접촉도 분리, `{ placed: PlacedBar[]; laneCount }` 반환
    - _Requirements: 7.1_
  - [x] 6.2 `buildTooltipModel` 구현
    - Milestone명, Jira Key, 원본상태, 분석상태, 계획시작일/종료일(원본 문자열), WBS 담당자, SKT/B 담당자 포함
    - 지연(delayDays) 정보는 의도적으로 제외
    - _Requirements: 9.1_
  - [x]* 6.3 레인/툴팁 속성 테스트 작성
    - **Property 8: 같은 레인의 막대는 겹치지 않는다** — 동일 laneIndex 두 막대 구간 비겹침, `laneCount >= 최대 동시 겹침 수` (fast-check, 겹침/비겹침/경계접촉 생성기, 최소 100회) _Property 8_ _Requirements: 7.1_
    - **Property 11: 툴팁 모델은 필수 필드를 포함하고 지연을 제외한다** — 필수 8개 필드 포함, delayDays 미포함 (fast-check, 최소 100회) _Property 11_ _Requirements: 9.1_
    - _Requirements: 7.1, 9.1_

- [x] 7. 체크포인트 - 순수 로직 및 테스트 전체 통과 확인
  - `npx tsc --noEmit`과 `npx vitest run`으로 milestoneColors/timelineLayout 및 기존 테스트가 모두 통과하는지 확인, 문제 발생 시 사용자에게 문의

- [x] 8. 타임라인 하위 UI 컴포넌트 구현
  - [x] 8.1 `src/components/views/timeline/GanttBar.tsx` 구현
    - `PlacedBar`+`TimeScale` 기반 absolute 배치: `left=dateToX(start)`, `width=durationToWidth(start,end)`, `top=laneIndex*(BAR_HEIGHT+LANE_GAP)`
    - `getBarColorClass(columnId)` 색상, Revise는 점선 테두리, `badge` 존재 시 Review/이동 칩 표시, hover 이벤트로 툴팁 모델 전달
    - _Requirements: 6.1, 6.2, 6.3, 8.2_
  - [x] 8.2 `src/components/views/timeline/TimelineTooltip.tsx`, `BadgeChip` 구현
    - `TooltipModel`을 hover 위치 절대 좌표 팝오버로 렌더(단일 인스턴스), Review(주황)/이동(회색·빨강 계열) 뱃지 칩 라벨/색상 구분
    - _Requirements: 8.2, 9.1_
  - [x] 8.3 `src/components/views/timeline/TimelineHeader.tsx` 구현
    - `sticky top-0` 날짜 눈금 헤더, ticks 렌더, today marker 상단 표시, 좌상단 코너 셀 `sticky top-0 left-0` 이중 고정
    - _Requirements: 5.1, 5.3, 5.4_
  - [x] 8.4 `TaskIdRow`, `DomainGroup`, `TrackGroup` 행/그룹 컴포넌트 구현
    - `TaskIdRow`: 좌측 `LeftFixedCell`(sticky left-0, 업무ID/업무명/현재 Milestone, 그룹 해제 시 도메인 라벨 병기) + 우측 `LaneArea`(relative, packLanes로 GanttBar 배치, 동적 행 높이)
    - `DomainGroup`: 도메인명 + 업무 ID 건수 헤더, collapse 토글, 접힘 시 하위 미렌더
    - `TrackGroup`: Track명 + 기간(없으면 '-') 헤더, collapse 토글, `groupByDomain=false`면 도메인 헤더 없이 행 나열, 접힘 시 하위 미렌더
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.3, 7.1, 13.3_
  - [x] 8.5 `TimelineToolbar`, `TimelineFilterPanel` 구현
    - `TimelineToolbar`: 전체 펼치기/닫기, 분과 그룹 해제 토글, 월/주 단위 전환 버튼
    - `TimelineFilterPanel`: 칸반 FilterPanel 패턴 재사용(WBS/SKT·B 담당자, 업무 ID input + 초기화), 탭 로컬 state로 관리
    - _Requirements: 3.4, 3.5, 5.2, 10.1_

- [x] 9. 메인 뷰(MilestoneTimelineView) 구현 및 오케스트레이션
  - [x] 9.1 `src/components/views/MilestoneTimelineView.tsx` 구현
    - `useSbfAnalysis()`로 `taskIdGroups`/`isReady` 사용, 상태: `filter`, `unit`(기본 'week'), `groupByDomain`(기본 true), `collapsed` Set, `hover`
    - useMemo 파이프라인: `applyTimelineFilter` → `buildTimelineHierarchy` → `computeTimeScale` → 행별 `packLanes`
    - `TimelineCanvas`(overflow-x auto) 내부에 좌우 flex 레이아웃(LeftFixedCell sticky + LaneArea absolute) 조립, z-index(코너30>헤더/좌측20>막대10)
    - 그룹 키(`track:${track}`, `domain:${track}/${domain}`)로 전체 펼치기/닫기 및 개별 토글, 접힌 그룹 하위 렌더 스킵
    - Empty/Loading 처리: `!isReady`, 빈 트리, 필터 결과 빈 경우 각각 안내 메시지
    - _Requirements: 3.4, 3.5, 4.3, 5.2, 5.3, 10.1, 11.1, 12.1, 13.1, 13.2, 13.3_
  - [x]* 9.2 메인 뷰 상태 전이/Empty 단위 테스트 작성
    - 전체 닫기 → collapsed set에 모든 그룹 키 포함, 전체 펼치기 → 빈 set
    - `isReady=false`/빈 트리 Empty State 렌더 확인
    - _Requirements: 3.5, 13.2_

- [x] 10. 탭 등록 및 앱 통합
  - [x] 10.1 `src/components/layout/TabNavigation.tsx`에 탭 추가
    - `TABS` 배열에 `{ id: 'milestone-timeline', label: 'Milestone Timeline' }`를 `sbf-task-id` 다음, `domain-kanban` 앞에 삽입
    - _Requirements: 1.1_
  - [x] 10.2 `src/App.tsx`에 lazy import 및 렌더 연결
    - `MilestoneTimelineView` lazy import, `activeTab === 'milestone-timeline'`일 때 렌더
    - _Requirements: 1.1, 12.1_

- [x] 11. 최종 체크포인트 - 전체 타입 검사 및 테스트 통과 확인
  - `npx tsc --noEmit`과 `npx vitest run`으로 신규 코드 및 기존 테스트(칸반 회귀, sbfIntegration 포함)가 모두 통과하는지 확인, 문제 발생 시 사용자에게 문의

## Notes

- `*` 표시 하위 작업(단위/속성/통합 테스트)은 선택적이며 빠른 MVP를 위해 건너뛸 수 있다.
- 각 작업은 특정 Requirement 및 Property를 참조하여 추적성을 유지한다.
- 체크포인트로 점진적 검증을 보장한다.
- 속성 테스트는 design.md의 Correctness Property 1~11을 각각 단일 fast-check 테스트(최소 100회 반복)로 커버한다.
- 날짜 원본 보존 원칙: 표시에는 `planStartDate`/`planEndDate` 원본 문자열을 사용하고, `parseLocalDate`는 픽셀 계산 전용이다.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1"] },
    { "id": 1, "tasks": ["1.2", "2.2"] },
    { "id": 2, "tasks": ["1.3", "3.1", "3.2"] },
    { "id": 3, "tasks": ["3.3", "4.1", "5.1", "6.2"] },
    { "id": 4, "tasks": ["4.2", "5.2", "6.1"] },
    { "id": 5, "tasks": ["5.3", "6.3"] },
    { "id": 6, "tasks": ["8.1", "8.2", "8.3", "8.5", "10.1"] },
    { "id": 7, "tasks": ["8.4"] },
    { "id": 8, "tasks": ["9.1", "10.2"] },
    { "id": 9, "tasks": ["9.2"] }
  ]
}
```
