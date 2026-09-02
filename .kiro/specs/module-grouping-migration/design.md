# Design Document: module-grouping-migration

## Overview

이 설계는 앱 전반의 "SBF_도메인" 그룹핑 개념을 "모듈명(`[N]모듈명`)"으로 **완전히 대체**하는 리팩터링을 다룬다. 핵심은 (1) 파싱 소스 컬럼 변경(`[N]SBF_도메인` → `[N]모듈명`), (2) 내부 식별자 리네이밍(`sbfDomain`/`domain`/`sbfDomains`/`multi_domain` → `sbfModule`/`module`/`sbfModules`/`multi_module`), (3) UI/내보내기 라벨 변경(`도메인`/`SBF_도메인` → `모듈명`, `도메인 칸반보드` → `모듈 칸반보드`)이다.

기능적 알고리즘(그룹핑 로직, 정렬 규칙, 집계 계산)은 변경하지 않는다. 이 작업은 **의미 보존(behavior-preserving) 리네이밍 + 데이터 소스 스위칭**이며, 새 로직을 추가하지 않는다. 유일한 관찰 가능한 동작 변화는 그룹핑 기준 값의 출처가 `[N]SBF_도메인` 컬럼에서 `[N]모듈명` 컬럼으로 바뀐다는 점이다.

변경 파일 수가 많지만(약 20개 소스 + 7개 테스트), 대부분은 심볼 이름/문자열 리터럴의 기계적 치환이다. 리스크는 광범위 리네이밍에서의 누락으로, 이는 `tsc` 전수 컴파일과 기존 테스트 갱신으로 커버한다.

### 조사로 확인한 핵심 사실

1. **파서 조립 지점**: `ParsedTicket.sbfDomain`은 `src/hooks/useAnalysis.ts`에서 `normalized.sbfDomain`으로 채워진다. `normalizeRow`(`src/core/normalizer.ts`)는 `[N]SBF_도메인`을 기본값 `''`(빈 문자열)로 읽는다. `미지정` 정규화가 아니라 `''`를 저장하며, 그룹핑 지점에서 `group.domain || '미지정'` 패턴으로 표시 시 정규화한다.
2. **timelineLayout의 domain은 그룹핑용**: `timelineLayout.ts`의 `DomainGroup`/`byDomainOrder`/`leadingDomainNumber`/`domainKey`/`groupByDomain`/`TaskIdRow.domain`은 모두 `TaskIdGroup.domain`(= 모듈)을 소비하는 그룹핑 로직이다. `Track`(분과)과는 별개 개념이다. 따라서 모듈 그룹핑 개념으로 일괄 리네이밍 대상이다.
3. **`groupByDomain`은 외부 연동**: `groupByDomain` 플래그와 접힘 키 `domain:${track}/${domain}`은 `MilestoneTimelineView.tsx` ↔ `TimelineToolbar.tsx` ↔ `TimelineRows.tsx` 3개 파일에 걸쳐 있어 일괄 변경이 필요하다.
4. **탭 id `domain-kanban`은 순수 내부 식별자**: `App.tsx`의 뷰 라우팅 조건과 `FilterPanel.tsx`의 필터 비활성 조건에서만 참조된다. `activeTab`은 `App.tsx`에서 `useState('summary')`로 시작하며 **URL·localStorage 등 영속화가 전혀 없다.** 세션 내 메모리 상태일 뿐이다.
5. **`multi_domain` 경고는 미구현**: `WarningType`에 타입만 정의되어 있고 생성 코드가 없다(`taskIdAggregator.ts`에 `multi_track`만 생성). 타입명만 리네이밍한다.
6. **필수 컬럼은 13개**: `constants.ts`의 `REQUIRED_COLUMNS`에서 `[N]SBF_도메인`을 빼고 `[N]모듈명`을 넣어 총 13개 유지.

## Architecture

데이터 흐름은 변경되지 않는다. 그룹핑 값의 **출처 컬럼**만 바뀐다.

```mermaid
flowchart TD
    A["엑셀 행 Record"] --> B["normalizeRow<br/>src/core/normalizer.ts"]
    B -->|"row['[N]모듈명'] → sbfModule<br/>(기존: row['[N]SBF_도메인'] → sbfDomain)"| C["NormalizedRow.sbfModule"]
    C --> D["useAnalysis.ts<br/>ParsedTicket.sbfModule"]
    D --> E["aggregateByTaskId<br/>TaskIdGroup.module"]
    D --> F["applyFilters<br/>filters.sbfModules"]
    E --> G["buildTimelineHierarchy<br/>ModuleGroup / groupByModule"]
    E --> H["DomainKanbanView → ModuleKanbanView<br/>모듈 칸반보드"]
    E --> I["SBFTaskIdView<br/>group.module / '모듈명' 헤더"]
    D --> J["DetailView<br/>accessorKey 'sbfModule' / '모듈명'"]
    D --> K["csvExporter / excelExporter<br/>'모듈명' 헤더 / sbfModule 값"]

    L["validator.ts + REQUIRED_COLUMNS"] -.->|"'[N]모듈명' 필수 검증"| A
```

계층별 영향:

- **데이터/타입 계층** (`core/types.ts`, `core/sbf/types.ts`): 필드/타입명 리네이밍. 컴파일 전반에 파급되는 근원.
- **파싱/검증 계층** (`normalizer.ts`, `constants.ts`, `useAnalysis.ts`, `validator.ts`): 소스 컬럼 문자열 변경 + 필드 리네이밍. validator는 `REQUIRED_COLUMNS`를 순회할 뿐이라 코드 수정 없이 상수 변경만으로 동작한다.
- **집계/레이아웃 계층** (`taskIdAggregator.ts`, `timelineLayout.ts`, `aggregator.ts`): 필드 참조 리네이밍. 정렬/그룹핑 알고리즘 로직은 불변.
- **UI 계층** (뷰/레이아웃 컴포넌트): 필드 참조 + 표시 문자열/헤더/placeholder 리네이밍.
- **내보내기 계층** (`csvExporter.ts`, `excelExporter.ts`): 헤더 문자열 + 값 키 리네이밍.

### 심볼 리네이밍 원칙

- **의미 단위 일괄성**: 하나의 논리 개념(모듈 그룹)을 나타내는 심볼은 파일 경계를 넘어 함께 바뀌어야 한다. 예: `TaskIdGroup.module`을 바꾸면 이를 읽는 `timelineLayout`, `DomainKanbanView`, `SBFTaskIdView`가 모두 함께 바뀐다.
- **문자열 리터럴 구분**: 사용자에게 보이는 라벨(`'도메인 칸반보드'`, `'SBF_도메인'`, `'도메인'`)은 확정된 UI 명칭 변경만 적용한다. 확정되지 않은 라벨(타임라인 "분과 그룹" 토글)은 유지한다(아래 결정 참조).
- **검증 도구**: 리네이밍 완료 후 `tsc`(타입 체크)와 `vitest`(기존 테스트)로 누락을 전수 확인한다.

## Rename Mapping (정확한 리네이밍 매핑)

파일별 기존 식별자/리터럴 → 새 식별자/리터럴. "종류" 컬럼은 심볼(타입/필드/변수/함수)인지 문자열 리터럴(UI 라벨/컬럼 소스)인지 구분한다.

### 데이터/타입 계층

| 파일 | 기존 | 새 값 | 종류 |
| --- | --- | --- | --- |
| `src/core/types.ts` | `ParsedTicket.sbfDomain: string` | `ParsedTicket.sbfModule: string` | 필드 |
| `src/core/types.ts` | 주석 `/** SBF 도메인 */` | `/** 모듈명 */` | 주석 |
| `src/core/types.ts` | `FilterState.sbfDomains: string[]` | `FilterState.sbfModules: string[]` | 필드 |
| `src/core/sbf/types.ts` | `TaskIdGroup.domain: string` | `TaskIdGroup.module: string` | 필드 |
| `src/core/sbf/types.ts` | `WarningType` 멤버 `'multi_domain'` | `'multi_module'` | 타입 리터럴 멤버 |
| `src/core/sbf/types.ts` | `ConnectionEvidence.type` 멤버 `'domain_match'` | 유지 (아래 결정 D5) | — |

### 파싱/검증 계층

| 파일 | 기존 | 새 값 | 종류 |
| --- | --- | --- | --- |
| `src/core/normalizer.ts` | `NormalizedRow.sbfDomain: string` | `NormalizedRow.sbfModule: string` | 필드 |
| `src/core/normalizer.ts` | `sbfDomain: trimOrDefault(row['[N]SBF_도메인'], '')` | `sbfModule: trimOrDefault(row['[N]모듈명'], '')` | 필드 + 컬럼 소스 문자열 |
| `src/utils/constants.ts` | `REQUIRED_COLUMNS`에 `'[N]SBF_도메인'` 포함 | `'[N]SBF_도메인'` 제거, `'[N]모듈명'` 추가 (총 13개) | 상수 배열 문자열 |
| `src/hooks/useAnalysis.ts` | `sbfDomain: normalized.sbfDomain` | `sbfModule: normalized.sbfModule` | 필드 참조 |
| `src/core/validator.ts` | (코드 변경 없음 — `REQUIRED_COLUMNS` 순회) | — | — |

### 집계/레이아웃 계층

| 파일 | 기존 | 새 값 | 종류 |
| --- | --- | --- | --- |
| `src/core/sbf/taskIdAggregator.ts` | `tickets.map(t => t.sbfDomain)` | `tickets.map(t => t.sbfModule)` | 필드 참조 |
| `src/core/sbf/taskIdAggregator.ts` | 지역변수 `domains` / `domain` | `modules` / `module` | 지역변수 |
| `src/core/sbf/taskIdAggregator.ts` | `group: { ... domain, ... }` | `{ ... module, ... }` | 객체 리터럴 키 |
| `src/core/sbf/taskIdAggregator.ts` | 주석 `// 도메인: unique 도메인 수집` | `// 모듈: unique 모듈 수집` | 주석 |
| `src/core/aggregator.ts` | `filters.sbfDomains` (2회) | `filters.sbfModules` | 필드 참조 |
| `src/core/aggregator.ts` | `ticket.sbfDomain` | `ticket.sbfModule` | 필드 참조 |
| `src/core/aggregator.ts` | 주석 `// sbfDomains 필터` 등 | `// sbfModules 필터` | 주석 |

### 타임라인 레이아웃 (`src/core/sbf/timelineLayout.ts`)

`domain` 관련 심볼은 모두 `TaskIdGroup.module`을 소비하는 **모듈 그룹핑** 로직이다. Track(분과)과는 별개이므로 함께 리네이밍한다.

| 기존 | 새 값 | 종류 |
| --- | --- | --- |
| `TaskIdRow.domain: string` | `TaskIdRow.module: string` | 필드 |
| `interface DomainGroup { domain; taskCount; rows }` | `interface ModuleGroup { module; taskCount; rows }` | 타입 + 필드 |
| `TrackGroup.domains: DomainGroup[]` | `TrackGroup.modules: ModuleGroup[]` | 필드 |
| `buildTimelineHierarchy(groups, { groupByDomain })` | `buildTimelineHierarchy(groups, { groupByModule })` | 함수 옵션 필드 |
| `leadingDomainNumber(domain)` | `leadingModuleNumber(module)` | 함수 |
| `byDomainOrder(a, b)` | `byModuleOrder(a, b)` | 함수 (정렬 로직 불변) |
| 지역변수 `domain` / `const domain = g.domain \|\| '미지정'` | `module` / `const module = g.module \|\| '미지정'` | 지역변수 |
| `opts.groupByDomain ? domain : '__flat__'` | `opts.groupByModule ? module : '__flat__'` | 참조 |
| 주석 `/** 도메인 그룹 */`, `/** 그룹 해제 시 행 라벨 병기용 도메인 */` 등 | `모듈 그룹` / `모듈` | 주석 |

> **주의**: `byDomainOrder`/`leadingDomainNumber`의 정렬 규칙(선두 숫자 우선 → 문자열 → `미지정` 뒤)은 **그대로 유지**하고 함수/변수명만 바꾼다. `Module_Sort_Order` 동작 근거는 아래 D4 참조. `byTrackName`, `TrackGroup.track`, `computeTrackPeriod` 등 **Track(분과) 관련 심볼은 변경하지 않는다**.

### UI 계층 — 뷰 컴포넌트

| 파일 | 기존 | 새 값 | 종류 |
| --- | --- | --- | --- |
| `src/components/views/DetailView.tsx` | `accessorKey: 'sbfDomain'` | `accessorKey: 'sbfModule'` | 컬럼 접근자(필드명) |
| `src/components/views/DetailView.tsx` | `header: 'SBF_도메인'` | `header: '모듈명'` | UI 라벨 |
| `src/components/views/SBFTaskIdView.tsx` | `accessorKey: 'domain', header: '도메인'` | `accessorKey: 'module', header: '모듈명'` | 접근자 + UI 라벨 |
| `src/components/views/SBFTaskIdView.tsx` | placeholder `"업무 ID, 업무명, 도메인 검색..."` | `"업무 ID, 업무명, 모듈명 검색..."` | UI 라벨 |
| `src/components/views/SBFTaskIdView.tsx` | KPI 라벨 `<span>도메인</span>` / `group.domain` | `모듈명` / `group.module` | UI 라벨 + 필드 참조 |
| `src/components/views/SBFTaskIdView.tsx` | `WARNING_TYPE_LABELS.multi_domain: '다중 도메인'` | `multi_module: '다중 모듈'` | 타입 키 + UI 라벨 |
| `src/components/layout/FilterPanel.tsx` | `filterOptions.sbfDomains`, `sbfDomainsSet`, `filters.sbfDomains`, `ticket.sbfDomain` | `sbfModules`, `sbfModulesSet`, `filters.sbfModules`, `ticket.sbfModule` | 필드/변수 참조 |
| `src/components/layout/FilterPanel.tsx` | 안내문 `'도메인 칸반보드는 자체 필터를 사용합니다. (필터 비활성)'` | `'모듈 칸반보드는 자체 필터를 사용합니다. (필터 비활성)'` | UI 라벨 |
| `src/components/views/TrackView.tsx` | `filters.sbfDomains` (2회), `t.sbfDomain` | `filters.sbfModules`, `t.sbfModule` | 필드 참조 |

### UI 계층 — 칸반 뷰 (`src/components/views/DomainKanbanView.tsx`)

이 파일에는 로컬 타입 `DomainGroup`(뷰 전용, `timelineLayout`의 것과 별개)과 다수의 `domain` 지역변수/문자열이 있다. 파일명 리네이밍은 하지 않고(위험 대비 이득 낮음, 아래 D6) **컴포넌트/심볼/라벨만** 모듈 개념으로 정리한다.

| 기존 | 새 값 | 종류 |
| --- | --- | --- |
| 컴포넌트 `DomainKanbanView` (default export) | `ModuleKanbanView` | 컴포넌트명 |
| 로컬 `interface DomainGroup { domain; totalTickets; taskIdRows }` | `interface ModuleGroup { module; totalTickets; taskIdRows }` | 타입 + 필드 |
| 컴포넌트 `DomainKanbanMatrix` | `ModuleKanbanMatrix` | 컴포넌트명 |
| `group.domain` / `domainGroups` / `domainMap` / `collapsedDomains` / `toggleDomain` | `group.module` / `moduleGroups` / `moduleMap` / `collapsedModules` / `toggleModule` | 변수/함수 |
| 화면 제목 `<h2>도메인 칸반보드</h2>` (3곳: 로딩/빈/정상) | `<h2>모듈 칸반보드</h2>` | UI 라벨 |
| `{domainGroups.length}개 도메인, 총 ...` | `{moduleGroups.length}개 모듈, 총 ...` | UI 라벨 |
| `group.domain` 소비: `group.module`; `const domain = group.domain \|\| '미지정'` | `const module = group.module \|\| '미지정'` | 필드 참조 |
| `App.tsx` import `DomainKanbanView` (lazy) | `ModuleKanbanView` | import (자동 갱신 대상) |

> **주의**: `DomainKanbanView.tsx`에도 로컬 `FilterState`(wbsAssignee/sktbAssignee/sbfTaskId)가 있으나 이는 칸반 자체 필터로 모듈과 무관하므로 변경하지 않는다.

### UI 계층 — 타임라인 (그룹핑 외부 연동, 일괄 변경)

`groupByDomain` 플래그와 접힘 키는 3개 파일에 걸쳐 있어 함께 바꾼다.

| 파일 | 기존 | 새 값 | 종류 |
| --- | --- | --- | --- |
| `MilestoneTimelineView.tsx` | `groupByDomain` state / setter `setGroupByDomain` | `groupByModule` / `setGroupByModule` | 상태 변수 |
| `MilestoneTimelineView.tsx` | `buildTimelineHierarchy(filtered, { groupByDomain })` | `{ groupByModule }` | 옵션 키 |
| `MilestoneTimelineView.tsx` | 접힘 키 `` `domain:${track.track}/${domain.domain}` `` | `` `module:${track.track}/${module.module}` `` | 키 문자열 |
| `MilestoneTimelineView.tsx` | `track.domains` 순회 | `track.modules` | 필드 참조 |
| `TimelineToolbar.tsx` | props `groupByDomain` / `onToggleGroupByDomain` | `groupByModule` / `onToggleGroupByModule` | props |
| `TimelineRows.tsx` | props `groupByDomain`; `domainKey(track, domain)`; `track.domains`; `DomainGroupView` | `groupByModule`; `moduleKey(track, module)`; `track.modules`; `ModuleGroupView` | props/함수/컴포넌트 |

> **타임라인 토글 문구는 변경하지 않는다 (D3)**: `TimelineToolbar.tsx`의 `'분과 그룹 해제'` / `'분과 그룹 사용'` 및 관련 주석의 "분과 그룹" 표현은 **사용자 확정 범위 밖**이다. 확정된 UI 명칭 변경은 "도메인 칸반보드→모듈 칸반보드"와 상세/내보내기 헤더뿐이다. 타임라인 토글 라벨은 현행 유지한다. 단, `groupByDomain` 등 **내부 식별자**는 코드 일관성을 위해 `groupByModule`로 리네이밍한다(사용자에게 보이지 않음).

### UI 계층 — 탭 네비게이션 (`src/components/layout/TabNavigation.tsx`)

| 기존 | 새 값 | 종류 |
| --- | --- | --- |
| `{ id: 'domain-kanban', label: '도메인 칸반보드' }` | `{ id: 'domain-kanban', label: '모듈 칸반보드' }` | **라벨만 변경, id 유지** |

> **탭 id `'domain-kanban'`은 유지한다 (D2)**. 근거는 아래 결정 D2.

### 내보내기 계층

| 파일 | 기존 | 새 값 | 종류 |
| --- | --- | --- | --- |
| `src/export/csvExporter.ts` | 헤더 배열 원소 `'SBF_도메인'` | `'모듈명'` | UI/산출물 라벨 |
| `src/export/csvExporter.ts` | `ticket.sbfDomain` | `ticket.sbfModule` | 필드 참조 |
| `src/export/excelExporter.ts` | `{ header: 'SBF_도메인', key: 'sbfDomain', width: 14 }` | `{ header: '모듈명', key: 'sbfModule', width: 14 }` | 헤더 라벨 + row 키 |
| `src/export/excelExporter.ts` | `sbfDomain: ticket.sbfDomain` (addRow) | `sbfModule: ticket.sbfModule` | 객체 키 + 필드 참조 |

> **주의**: excelExporter의 `translateWarningType` 맵은 `DataQualityWarning['type']`만 다루며 `multi_domain`을 포함하지 않는다. 변경 불필요.

## Components and Interfaces

### 설계 결정

#### D1. `normalizeRow`의 빈 모듈명 정규화 (`미지정` 처리)

**현황**: `normalizeRow`는 `sbfDomain: trimOrDefault(row['[N]SBF_도메인'], '')`로 빈 값을 `''`(빈 문자열)로 저장한다. `미지정`이 아니다. `미지정` 정규화는 그룹핑 지점(`taskIdAggregator`는 `d !== ''` 필터, kanban/timeline은 `g.module || '미지정'`)에서 이루어진다.

**결정**: **기존 동작을 그대로 유지**한다. 즉 `sbfModule: trimOrDefault(row['[N]모듈명'], '')`로 빈 값을 `''`로 저장하고, 표시/그룹핑 지점에서 `미지정`으로 정규화하는 현행 패턴을 유지한다.

**근거**: 요구사항 R1.3/R9는 "그룹핑/표시/정렬에서 빈 값이 `미지정`으로 다뤄질 것"을 요구하며, 이는 이미 그룹핑 지점에서 충족된다. 이 작업은 동작 보존 리팩터링이므로 정규화 위치를 옮기면 불필요한 동작 변화(파서 출력값 변경)를 유발한다. `normalizeRow` 기본값을 바꾸지 않는 것이 회귀 위험이 가장 낮다. 이 판단은 R1.3/R9의 인수 조건("`미지정`으로 처리된다")을 그룹핑 계층에서 만족시키는 것으로 해석한다.

#### D2. 탭 id `'domain-kanban'` 유지

**결정**: 탭 **라벨**은 `'모듈 칸반보드'`로 변경하되, 탭 **id** `'domain-kanban'`은 **변경하지 않는다**.

**근거 (조사 결과)**: `'domain-kanban'` id는 `App.tsx`의 `activeTab === 'domain-kanban'` 뷰 라우팅 조건과 `FilterPanel.tsx`의 필터 비활성 조건에서만 참조되는 **순수 내부 식별자**다. `activeTab`은 `App.tsx`에서 `useState('summary')`로 초기화되며 **URL 쿼리/해시나 localStorage 등 어떠한 영속화도 없다**(전 코드 검색으로 확인). id를 바꿔도 기능상 무해하지만, 이득이 전혀 없고 App.tsx/FilterPanel.tsx의 조건문을 동시에 정확히 바꿔야 하는 누락 리스크만 추가된다. 따라서 id는 유지하고 라벨만 변경한다.

#### D3. 타임라인 "분과 그룹" 토글 문구 유지

**결정**: `TimelineToolbar.tsx`의 사용자 노출 문구 `'분과 그룹 사용'`/`'분과 그룹 해제'`는 **변경하지 않는다**. 반면 내부 식별자 `groupByDomain` → `groupByModule`는 코드 일관성을 위해 리네이밍한다.

**근거**: 사용자 확정 UI 명칭 변경 범위는 (a) 도메인 칸반보드→모듈 칸반보드, (b) 상세 뷰 헤더/placeholder, (c) 내보내기 헤더로 한정된다. 타임라인 토글 문구는 요구사항에 명시되지 않았고, "분과"는 기존 화면에서 Track과 모듈 그룹을 아우르는 관용 표현으로 쓰여 왔다. 확정되지 않은 문구를 임의로 바꾸면 승인 범위를 벗어나므로 유지한다. 내부 식별자는 사용자에게 보이지 않으므로 D-매핑대로 리네이밍한다.

#### D4. `Module_Sort_Order` 동작 유지

**결정**: 정렬 함수(`byDomainOrder`→`byModuleOrder`, `leadingDomainNumber`→`leadingModuleNumber`)의 **로직은 그대로 두고 이름만 변경**한다.

**근거**: 기존 정렬 규칙은 "선두 숫자 있으면 숫자 오름차순 → 없으면 `localeCompare('ko')` → `미지정`은 맨 뒤"이다(R4.2~R4.5와 일치). 모듈명(`[T기획]CVM` 등)에는 `01.` 같은 선두 숫자 접두어가 없으므로 `leadingModuleNumber`는 항상 `null`을 반환하고, 실제로는 문자열 정렬(fallback) 경로로 동작한다. 이는 R4의 참고 사항으로 명시된 의도된 동작이며 회귀가 아니다. 로직 변경 불필요.

#### D5. `multi_module` 경고 — 타입명만 변경

**결정**: `WarningType`의 `'multi_domain'` → `'multi_module'` 리네이밍과 `SBFTaskIdView`의 `WARNING_TYPE_LABELS` 키/라벨(`'다중 도메인'`→`'다중 모듈'`) 변경만 수행한다. **생성 로직은 신규 구현하지 않는다.**

**근거 (조사 결과)**: `taskIdAggregator.ts`는 `multi_track` 경고만 생성하며 `multi_domain`을 push하는 코드는 존재하지 않는다. 타입은 정의되어 있으나 미사용 상태다. R3.3/R10.5에 따라 타입명 리네이밍으로 한정한다. 또한 `ConnectionEvidence.type`의 `'domain_match'` 멤버는 별개 개념(연결 근거 유형)이고 사용자 확정 리네이밍 대상이 아니므로 **변경하지 않는다**(범위 밖).

#### D6. `DomainKanbanView.tsx` 파일명 유지

**결정**: 컴포넌트/심볼/라벨은 모듈 개념으로 리네이밍하되, **파일 경로 `DomainKanbanView.tsx`는 변경하지 않는다**.

**근거**: 파일명 변경은 import 경로 갱신을 강제하고(App.tsx의 lazy import 등) diff 노이즈를 키운다. 기능·가독성 이득 대비 리스크가 높다. default export 컴포넌트명(`ModuleKanbanView`)만 바꾸면 사용처는 import alias로 자연 흡수되며, 파일명은 후속 정리 과제로 남긴다. (파일명까지 바꾸려면 import 자동 갱신 도구 사용을 권장한다.)

### 변경 대상 인터페이스 요약

리네이밍 후 핵심 인터페이스 시그니처:

```typescript
// src/core/types.ts
interface ParsedTicket {
  // ...
  sbfModule: string;      // was: sbfDomain
  // ...
}
interface FilterState {
  // ...
  sbfModules: string[];   // was: sbfDomains
  // ...
}

// src/core/sbf/types.ts
interface TaskIdGroup {
  taskId: string;
  taskName: string;
  idType: IdType;
  module: string;         // was: domain
  tracks: string[];
  // ...
}
type WarningType = /* ... */ | 'multi_track' | 'multi_module' /* was multi_domain */ | /* ... */;

// src/core/sbf/timelineLayout.ts
interface TaskIdRow {
  // ...
  module: string;         // was: domain
  // ...
}
interface ModuleGroup {   // was: DomainGroup
  module: string;         // was: domain
  taskCount: number;
  rows: TaskIdRow[];
}
interface TrackGroup {
  track: string;
  period: { start: string; end: string } | null;
  modules: ModuleGroup[]; // was: domains
  rows: TaskIdRow[];
}
function buildTimelineHierarchy(
  groups: TaskIdGroup[],
  opts: { groupByModule: boolean }  // was: groupByDomain
): TimelineTree;
```

## Data Models

관찰 가능한 데이터 모델 변화는 **필드명 리네이밍 + 소스 컬럼 스위칭**뿐이다. 값 타입, 구조, 카디널리티는 불변.

| 모델 | 필드 변화 | 값 출처 변화 |
| --- | --- | --- |
| `NormalizedRow` | `sbfDomain` → `sbfModule` | `row['[N]SBF_도메인']` → `row['[N]모듈명']` |
| `ParsedTicket` | `sbfDomain` → `sbfModule` | (상동, 파서 통해 전파) |
| `FilterState` | `sbfDomains` → `sbfModules` | 값 의미: 선택된 모듈명 배열 |
| `TaskIdGroup` | `domain` → `module` | `tickets[].sbfModule`의 첫 비-`''` 값 |
| `TaskIdRow` | `domain` → `module` | `TaskIdGroup.module` |
| `ModuleGroup`(구 `DomainGroup`) | `domain` → `module` | 그룹핑 키 |
| `WarningType` | `'multi_domain'` → `'multi_module'` | (미생성, 타입만) |

**필수 컬럼 집합 (13개, 변경 후)**:

```
키, 요약, [N]진척집계대상, 상태, [N]계획시작일, [N]계획종료일,
[N]SKT/B점검일, [N]WBS 담당자, [N]SKT/B 담당자, [N]모듈명,
[N]SBF_업무ID/명, [N]WBS Level6, [N]WBS Level7
```

(기존 대비 `[N]SBF_도메인` 제거, `[N]모듈명` 추가 — 개수 13개 유지)

## Error Handling

이 리팩터링은 새로운 런타임 에러 경로를 도입하지 않는다. 관련 에러 처리는 기존 검증 흐름을 그대로 사용한다.

- **필수 컬럼 누락 (R2.3/R2.4)**: `validator.ts`의 `validateSchema`는 `REQUIRED_COLUMNS`를 순회하여 누락 컬럼을 수집하고 `CriticalError { type: 'missing_columns', message, details }`를 반환한다. `[N]모듈명`이 `REQUIRED_COLUMNS`에 추가되면, 해당 컬럼이 없는 엑셀은 **코드 수정 없이** 자동으로 검증 실패한다. `details`에 `'[N]모듈명'`이 포함되어 오류 메시지에 노출된다. validator 로직은 손대지 않는다.
- **빈 모듈명 (R9)**: 빈/공백 값은 파서에서 `''`로 저장되고 그룹핑 시 `미지정`으로 정규화된다(D1). 에러가 아닌 정상 처리 경로다.
- **컴파일 타임 안전성**: 필드 리네이밍은 TypeScript 타입 시스템이 강제한다. 리네이밍 누락 시 `tsc`가 컴파일 에러로 즉시 검출한다(예: `Property 'sbfDomain' does not exist on type 'ParsedTicket'`). 이는 광범위 리네이밍의 1차 안전망이다(리스크 항목 참조).

## Testing Strategy

### PBT 적합성 판단: 부적합 (Correctness Properties 섹션 생략)

이 작업은 **식별자 리네이밍 + 컬럼 소스 변경 리팩터링**으로, 새로운 알고리즘 로직을 도입하지 않는다. Property-Based Testing이 부적합한 이유:

1. **테스트 대상이 "동작 보존"**: 검증할 것은 "리네이밍 후에도 기존과 동일하게 동작하는가"이다. 이는 "모든 입력 X에 대해 속성 P(X)가 성립한다"는 보편 명제가 아니라, 기존 예제 기반 테스트가 리네이밍된 심볼/컬럼으로도 통과하는지의 문제다.
2. **입력 다양성이 새 버그를 드러내지 않음**: 정렬/그룹핑/집계 알고리즘 자체는 변경되지 않으므로 100회 랜덤 반복이 2~3개 예제보다 더 많은 버그를 찾지 못한다. 유일한 동작 변화(컬럼 소스 스위칭)는 단일 예제로 완전히 검증된다.
3. **기존 정렬/그룹핑 로직은 이미 커버됨**: `Module_Sort_Order`(구 `byDomainOrder`) 등 정렬 규칙은 기존 `timelineLayout.test.ts`가 예제로 검증하며, 로직 불변이므로 재작성 불필요(심볼명만 갱신).

따라서 **Correctness Properties 섹션을 생략**하고, 기존 테스트 갱신 + 예제 기반 검증에 집중한다.

### 테스트 프레임워크

기존과 동일하게 **Vitest**를 사용한다(신규 도입 없음). 단일 실행은 `vitest --run`으로 수행한다(watch 모드 금지).

### 기존 테스트 갱신 (예제 기반)

리네이밍/컬럼 변경에 맞춰 아래 테스트의 참조를 갱신한다. 로직 변화가 없으므로 assertion 값은 대부분 유지하고 심볼/컬럼 문자열만 바꾼다.

| 테스트 파일 | 갱신 내용 |
| --- | --- |
| `src/core/normalizer.test.ts` | 입력 행 키 `'[N]SBF_도메인'` → `'[N]모듈명'`; 기대 필드 `result.sbfDomain` → `result.sbfModule` (빈값 시 `''` 유지 — D1) |
| `src/core/parser.test.ts` | `[N]모듈명` 컬럼 포함 픽스처; `ParsedTicket.sbfModule` 검증 |
| `src/core/validator.test.ts` | `REQUIRED_COLUMNS` 기반 헤더 — 상수 변경으로 자동 반영. `[N]모듈명` 누락 시 `missing_columns`/`details` 검증 추가·조정 |
| `src/core/sbf/taskIdAggregator.test.ts` | 픽스처 `sbfDomain` → `sbfModule`; 기대 `group.domain` → `group.module` |
| `src/core/monthlyAllocator.test.ts` | 픽스처 `sbfDomain` → `sbfModule` |
| `src/core/sbf/__tests__/timelineLayout.test.ts` | 픽스처 `sbfDomain` → `sbfModule`; `TaskIdRow.domain`/`DomainGroup`/`groupByDomain`/`track.domains` → `module`/`ModuleGroup`/`groupByModule`/`track.modules`; `Module_Sort_Order` 정렬 검증(문자열 정렬, `미지정` 맨 뒤) |
| `src/__tests__/integration/pipeline.test.ts` | `makeHeaders`는 `REQUIRED_COLUMNS` 기반 — 자동 반영. `[N]모듈명` 값이 파이프라인 끝까지 `sbfModule`로 전파됨을 검증; 누락 시 `missing_columns` details 개수 조정 |

### 신규/보강 예제 기반 검증 포인트

기존 테스트로 커버되지 않는 변경점은 예제 테스트로 보강한다:

1. **파싱 (R1)**: `[N]모듈명` 값이 있는 행 → `sbfModule`에 trim된 값 저장. 빈/공백 값 → `''`(그룹핑 시 `미지정`). `[N]SBF_도메인` 값은 무시됨.
2. **필수 컬럼 검증 실패 (R2)**: `[N]모듈명` 누락 헤더 → `validateSchema`가 `valid:false`, `error.type === 'missing_columns'`, `details`에 `'[N]모듈명'` 포함. `[N]SBF_도메인` 누락은 더 이상 실패 사유가 아님.
3. **집계 module 필드 (R3)**: 여러 티켓을 집계 → `TaskIdGroup.module`이 첫 비-`''` 모듈명. `multi_module` 경고는 생성되지 않음(미구현 유지).
4. **정렬 (R4)**: `Module_Sort_Order`가 문자열 정렬 경로로 동작(선두 숫자 없음), `미지정` 그룹은 맨 뒤.
5. **필터 (R5)**: `filters.sbfModules` 선택 시 해당 모듈 티켓만 통과; 빈 배열이면 모듈 기준 제외 없음.
6. **내보내기 (R8)**: csv/excel 상세 시트 헤더가 `'모듈명'`, 값이 `ticket.sbfModule`.

### 전수 검증 (누락 방지)

- **타입 체크**: `tsc --noEmit`(또는 `npm run build`의 타입 단계)로 리네이밍 누락을 컴파일 에러로 전수 검출. 광범위 리네이밍의 핵심 안전망.
- **전체 테스트**: `vitest --run`으로 갱신된 스위트 전부 통과 확인.
- **잔여 참조 스캔**: `sbfDomain`, `sbfDomains`, `multi_domain`, `\.domain`(TaskIdGroup/TaskIdRow 맥락), `groupByDomain`, `DomainGroup`, `byDomainOrder`, `leadingDomainNumber`, `'SBF_도메인'`, `'[N]SBF_도메인'` 문자열의 잔여 참조를 grep으로 스캔하여 의도적 유지분(탭 id `'domain-kanban'`, 파일명 `DomainKanbanView.tsx`, `ConnectionEvidence 'domain_match'`, 타임라인 "분과 그룹" 라벨)을 제외한 모든 항목이 치환되었는지 확인.

## 리스크 및 완화

| 리스크 | 영향 | 완화 |
| --- | --- | --- |
| 광범위 리네이밍 누락으로 컴파일 에러 | 빌드 실패 | `tsc` 전수 컴파일로 100% 검출. 필드 리네이밍은 타입 시스템이 강제하므로 런타임 은닉 버그 가능성 낮음 |
| 문자열 리터럴 누락(컬럼 소스, 헤더) | 런타임 오동작(그룹핑 빈값, 잘못된 헤더) | 문자열은 타입 체크가 안 되므로 예제 테스트로 명시 검증(검증 포인트 1·2·6). grep 잔여 스캔 병행 |
| 의도적 유지분을 실수로 변경 | 탭 라우팅/연결 근거 손상 | D2·D5·D6에 유지 대상 명시. grep 스캔 시 유지분 화이트리스트로 구분 |
| 타임라인 3파일 `groupByDomain` 부분 변경 | props 타입 불일치 | 3파일(View/Toolbar/Rows) 일괄 변경 + `tsc`로 props 정합성 검증 |
| 탭 id 변경 시 상태/URL 영향 | (해당 없음 — id 유지) | D2에서 id 유지 결정. 영속화 없음 확인됨. 향후 id 변경 시엔 App.tsx·FilterPanel.tsx 조건 동시 변경 필요 |
