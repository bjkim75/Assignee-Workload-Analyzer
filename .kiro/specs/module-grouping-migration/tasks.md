# Implementation Plan: module-grouping-migration

## Overview

SBF_도메인 그룹핑 개념을 모듈명(`[N]모듈명`)으로 완전 대체하는 동작 보존 리팩터링이다. 계층 순서(타입 → 파싱/검증 → 집계/레이아웃 → 필터/UI → 내보내기 → 테스트 → 전수 검증)로 진행하여, 타입 계층을 먼저 바꿈으로써 `tsc` 컴파일 에러가 후속 리네이밍 지점의 안내 역할을 하도록 한다.

PBT는 부적합하다(design.md의 Testing Strategy 참조: 동작 보존 리팩터링이며 Correctness Properties 섹션 없음). 따라서 속성 기반 테스트 없이 기존 예제 기반 테스트 갱신/보강만 수행한다.

의도적 유지 항목: 탭 id `'domain-kanban'`(D2), 타임라인 "분과 그룹" 사용자 문구(D3), `ConnectionEvidence 'domain_match'`(D5), 파일명 `DomainKanbanView.tsx`(D6).

## Tasks

- [x] 1. 데이터/타입 계층 리네이밍
  - [x] 1.1 `src/core/types.ts` 필드 리네이밍
    - `ParsedTicket.sbfDomain: string` → `sbfModule: string` (주석 `/** SBF 도메인 */` → `/** 모듈명 */`)
    - `FilterState.sbfDomains: string[]` → `sbfModules: string[]`
    - _Requirements: 1.1, 5.1_

  - [x] 1.2 `src/core/sbf/types.ts` 필드/타입 리터럴 리네이밍
    - `TaskIdGroup.domain: string` → `module: string`
    - `WarningType` 멤버 `'multi_domain'` → `'multi_module'`
    - 변경하지 않음: `ConnectionEvidence.type`의 `'domain_match'` 멤버 유지 (D5, 범위 밖)
    - _Requirements: 3.1, 3.3_

- [x] 2. 파싱/검증 계층 전환
  - [x] 2.1 `src/core/normalizer.ts` 소스 컬럼 스위칭 + 필드 리네이밍
    - `NormalizedRow.sbfDomain` → `sbfModule`
    - `sbfDomain: trimOrDefault(row['[N]SBF_도메인'], '')` → `sbfModule: trimOrDefault(row['[N]모듈명'], '')`
    - 빈/공백 값은 `''` 유지(그룹핑 지점에서 `미지정` 정규화 — D1). 기본값 변경하지 않음
    - _Requirements: 1.1, 1.2, 1.3, 9.1, 9.2_

  - [x] 2.2 `src/utils/constants.ts` 필수 컬럼 구성 변경
    - `REQUIRED_COLUMNS`에서 `'[N]SBF_도메인'` 제거, `'[N]모듈명'` 추가 (총 13개 유지)
    - _Requirements: 2.1, 2.2_

  - [x] 2.3 `src/hooks/useAnalysis.ts` 필드 전파 갱신
    - `sbfDomain: normalized.sbfDomain` → `sbfModule: normalized.sbfModule`
    - 변경하지 않음: `src/core/validator.ts`는 `REQUIRED_COLUMNS`를 순회할 뿐이라 코드 수정 없이 상수 변경만으로 `[N]모듈명` 필수 검증이 동작함 (2.2에서 자동 반영)
    - _Requirements: 1.1, 2.3, 2.4_

- [x] 3. 집계/레이아웃 계층 리네이밍 (정렬/그룹핑 로직 불변)
  - [x] 3.1 `src/core/sbf/taskIdAggregator.ts` 필드/변수 리네이밍
    - `tickets.map(t => t.sbfDomain)` → `t.sbfModule`
    - 지역변수 `domains`/`domain` → `modules`/`module`, 객체 리터럴 키 `domain` → `module`, 관련 주석 갱신
    - `미지정`이 아닌 첫 번째 모듈명을 그룹 식별자로 사용하는 로직은 불변
    - 변경하지 않음: `multi_module` 경고 생성 로직 신규 구현하지 않음 (미구현 상태 유지, D5)
    - _Requirements: 3.1, 3.2_

  - [x] 3.2 `src/core/sbf/timelineLayout.ts` 그룹핑 심볼 일괄 리네이밍
    - `TaskIdRow.domain` → `module`, `interface DomainGroup{domain}` → `ModuleGroup{module}`, `TrackGroup.domains` → `modules`
    - `buildTimelineHierarchy(..., { groupByDomain })` → `{ groupByModule }`
    - `leadingDomainNumber` → `leadingModuleNumber`, `byDomainOrder` → `byModuleOrder`, `domainKey` 관련 참조, 지역변수 `domain` → `module`, 주석 갱신
    - 변경하지 않음: `byTrackName`/`TrackGroup.track`/`computeTrackPeriod` 등 Track(분과) 심볼. 정렬 규칙 로직 불변 (D4)
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [x] 3.3 `src/core/aggregator.ts` 필터/필드 참조 리네이밍
    - `filters.sbfDomains`(2회) → `filters.sbfModules`, `ticket.sbfDomain` → `ticket.sbfModule`, 관련 주석 갱신
    - _Requirements: 5.2, 5.3_

- [x] 4. 필터/UI 계층 리네이밍
  - [x] 4.1 `src/components/layout/FilterPanel.tsx` 모듈 필터 옵션 전환
    - `filterOptions.sbfDomains`/`sbfDomainsSet`/`filters.sbfDomains`/`ticket.sbfDomain` → `sbfModules`/`sbfModulesSet`/`filters.sbfModules`/`ticket.sbfModule`
    - 안내문 `'도메인 칸반보드는 자체 필터를 사용합니다. (필터 비활성)'` → `'모듈 칸반보드는 ...'`
    - 변경하지 않음: 필터 비활성 조건의 탭 id 참조 `'domain-kanban'` 유지 (D2)
    - _Requirements: 5.1, 5.4_

  - [x] 4.2 `src/components/views/TrackView.tsx` 필드 참조 리네이밍
    - `filters.sbfDomains`(2회) → `filters.sbfModules`, `t.sbfDomain` → `t.sbfModule`
    - _Requirements: 5.2_

  - [x] 4.3 `src/components/views/DomainKanbanView.tsx` 컴포넌트/심볼/라벨 모듈화
    - 컴포넌트 `DomainKanbanView`(default export) → `ModuleKanbanView`, `DomainKanbanMatrix` → `ModuleKanbanMatrix`
    - 로컬 `interface DomainGroup{domain}` → `ModuleGroup{module}`
    - 변수/함수 `domainGroups`/`domainMap`/`collapsedDomains`/`toggleDomain`/`group.domain` → `moduleGroups`/`moduleMap`/`collapsedModules`/`toggleModule`/`group.module`
    - 화면 제목 `<h2>도메인 칸반보드</h2>`(로딩/빈/정상 3곳) → `모듈 칸반보드`, `{...}개 도메인` → `개 모듈`
    - 변경하지 않음: 파일명 `DomainKanbanView.tsx` 유지 (D6). 로컬 칸반 자체 필터(`FilterState` wbsAssignee 등)는 모듈과 무관하므로 유지
    - _Requirements: 6.1, 6.2, 6.4_

  - [x] 4.4 타임라인 3파일 `groupByModule` 일괄 전환
    - `MilestoneTimelineView.tsx`: state `groupByDomain`/`setGroupByDomain` → `groupByModule`/`setGroupByModule`, 옵션 키 `{ groupByModule }`, 접힘 키 `` `domain:${track}/${domain}` `` → `` `module:${track}/${module}` ``, `track.domains` → `track.modules`
    - `timeline/TimelineToolbar.tsx`: props `groupByDomain`/`onToggleGroupByDomain` → `groupByModule`/`onToggleGroupByModule`
    - `timeline/TimelineRows.tsx`: props `groupByDomain`, `domainKey(track, domain)` → `moduleKey(track, module)`, `track.domains` → `track.modules`, `DomainGroupView` → `ModuleGroupView`
    - 변경하지 않음: 사용자 노출 문구 `'분과 그룹 사용'`/`'분과 그룹 해제'` 유지 (D3, 내부 식별자만 리네이밍)
    - _Requirements: 4.1_

  - [x] 4.5 `src/components/views/DetailView.tsx` 모듈 컬럼 전환
    - `accessorKey: 'sbfDomain'` → `'sbfModule'`, `header: 'SBF_도메인'` → `'모듈명'`
    - _Requirements: 7.1, 7.2_

  - [x] 4.6 `src/components/views/SBFTaskIdView.tsx` 모듈 컬럼/라벨/경고 전환
    - `accessorKey: 'domain'` → `'module'`, `header: '도메인'` → `'모듈명'`
    - 검색 placeholder `"업무 ID, 업무명, 도메인 검색..."` → `"... 모듈명 검색..."`
    - KPI 라벨 `<span>도메인</span>` → `모듈명`, `group.domain` → `group.module`
    - `WARNING_TYPE_LABELS.multi_domain: '다중 도메인'` → `multi_module: '다중 모듈'`
    - _Requirements: 7.3, 7.4, 3.3_

  - [x] 4.7 `src/components/layout/TabNavigation.tsx` 탭 라벨 변경
    - 탭 라벨 `'도메인 칸반보드'` → `'모듈 칸반보드'`
    - 변경하지 않음: 탭 id `'domain-kanban'` 유지 (D2)
    - _Requirements: 6.3_

- [x] 5. 내보내기 계층 리네이밍
  - [x] 5.1 `src/export/csvExporter.ts` 헤더/값 전환
    - 헤더 배열 원소 `'SBF_도메인'` → `'모듈명'`, `ticket.sbfDomain` → `ticket.sbfModule`
    - _Requirements: 8.1, 8.2_

  - [x] 5.2 `src/export/excelExporter.ts` 헤더/키/값 전환
    - 컬럼 정의 `{ header: 'SBF_도메인', key: 'sbfDomain', width: 14 }` → `{ header: '모듈명', key: 'sbfModule', width: 14 }`
    - addRow `sbfDomain: ticket.sbfDomain` → `sbfModule: ticket.sbfModule`
    - 변경하지 않음: `translateWarningType` 맵은 `multi_domain`을 포함하지 않으므로 수정 불필요
    - _Requirements: 8.3, 8.4_

- [x] 6. 체크포인트 - 소스 컴파일 확인
  - `tsc --noEmit`로 소스 계층(1~5) 리네이밍 누락을 컴파일 에러로 전수 검출. 에러가 남아 있으면 해당 지점을 수정한다. 이상 발생 시 사용자에게 질문한다.

- [ ] 7. 기존 테스트 갱신 및 보강 (예제 기반)
  - [ ] 7.1 `src/core/normalizer.test.ts` 갱신·보강
    - 입력 행 키 `'[N]SBF_도메인'` → `'[N]모듈명'`, 기대 필드 `result.sbfDomain` → `result.sbfModule`
    - 보강: `[N]모듈명` 값 존재 시 trim 저장, 빈/공백 시 `''` 유지(D1), `[N]SBF_도메인` 값은 무시됨을 검증
    - _Requirements: 10.1, 1.1, 1.2, 1.3_

  - [ ] 7.2 `src/core/parser.test.ts` 갱신
    - `[N]모듈명` 컬럼 포함 픽스처, `ParsedTicket.sbfModule` 검증
    - _Requirements: 10.1_

  - [ ] 7.3 `src/core/validator.test.ts` 갱신·보강
    - `REQUIRED_COLUMNS` 기반 헤더는 상수 변경으로 자동 반영
    - 보강: `[N]모듈명` 누락 시 `valid:false`, `error.type === 'missing_columns'`, `details`에 `'[N]모듈명'` 포함 검증. `[N]SBF_도메인` 누락은 더 이상 실패 사유가 아님을 검증
    - _Requirements: 10.2, 2.3, 2.4_

  - [ ] 7.4 `src/core/sbf/taskIdAggregator.test.ts` 갱신·보강
    - 픽스처 `sbfDomain` → `sbfModule`, 기대 `group.domain` → `group.module`
    - 보강: `TaskIdGroup.module`이 첫 비-`''` 모듈명임을 검증. `multi_module` 경고 미생성 유지 확인(생성 동작 검증 제외)
    - _Requirements: 10.3, 10.5, 3.1, 3.2_

  - [ ] 7.5 `src/core/monthlyAllocator.test.ts` 갱신
    - 픽스처 `sbfDomain` → `sbfModule`
    - _Requirements: 10.3_

  - [ ] 7.6 `src/core/sbf/__tests__/timelineLayout.test.ts` 갱신·보강
    - 픽스처 `sbfDomain` → `sbfModule`, `TaskIdRow.domain`/`DomainGroup`/`groupByDomain`/`track.domains` → `module`/`ModuleGroup`/`groupByModule`/`track.modules`
    - 보강: `Module_Sort_Order` 정렬 검증(선두 숫자 없는 모듈명은 한국어 문자열 정렬, `미지정` 그룹 맨 뒤)
    - _Requirements: 10.3, 10.4, 4.2, 4.4, 4.5_

  - [ ] 7.7 `src/__tests__/integration/pipeline.test.ts` 갱신·보강
    - `makeHeaders`는 `REQUIRED_COLUMNS` 기반이라 자동 반영. `[N]모듈명` 값이 파이프라인 끝까지 `sbfModule`로 전파됨을 검증. `[N]모듈명` 누락 시 `missing_columns` details 개수 조정
    - _Requirements: 10.1, 10.3, 2.3_

  - [ ] 7.8 내보내기 헤더/값 검증 보강
    - csv/excel 상세 시트 헤더가 `'모듈명'`, 값이 `ticket.sbfModule`임을 검증(해당 exporter 테스트에 추가 또는 신규 케이스)
    - _Requirements: 10.3, 8.1, 8.2, 8.3, 8.4_

- [ ] 8. 최종 체크포인트 - 전수 검증
  - `tsc --noEmit` 전수 컴파일 통과, `vitest --run` 전체 테스트 통과 확인
  - grep 잔여 참조 스캔: `sbfDomain`, `sbfDomains`, `multi_domain`, `groupByDomain`, `DomainGroup`, `byDomainOrder`, `leadingDomainNumber`, `'SBF_도메인'`, `'[N]SBF_도메인'` 잔여 확인
  - 의도적 유지분 화이트리스트 제외: 탭 id `'domain-kanban'`(D2), 파일명 `DomainKanbanView.tsx`(D6), `ConnectionEvidence 'domain_match'`(D5), 타임라인 "분과 그룹" 라벨(D3)
  - 이상 발생 시 사용자에게 질문한다.

## Notes

- 이 작업은 동작 보존(behavior-preserving) 리네이밍 + 데이터 소스 스위칭이다. 알고리즘 로직은 변경하지 않는다.
- PBT는 부적합하여 속성 기반 테스트 없이 예제 기반 테스트 갱신/보강만 수행한다(design.md Testing Strategy).
- 각 작업은 추적성을 위해 특정 요구사항을 참조한다.
- 타입 계층(작업 1)을 먼저 변경하면 `tsc` 컴파일 에러가 후속 지점의 안내 역할을 한다.
- 테스트 관련 하위 작업은 이 리팩터링의 핵심 검증 수단이므로 optional(`*`) 처리하지 않는다.
- 의도적 유지 항목(D2 탭 id, D3 분과 그룹 문구, D5 domain_match, D6 파일명)은 각 작업에 "변경하지 않음"으로 명시했다.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1", "2.2"] },
    { "id": 2, "tasks": ["2.3", "3.1", "3.2", "3.3"] },
    { "id": 3, "tasks": ["4.1", "4.2", "4.3", "4.4", "4.5", "4.6", "4.7", "5.1", "5.2"] },
    { "id": 4, "tasks": ["7.1", "7.2", "7.3", "7.4", "7.5", "7.6", "7.7", "7.8"] }
  ]
}
```
