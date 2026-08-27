# Design: 도메인 칸반보드

## 1. 아키텍처 개요

### 1.1 데이터 흐름
- SbfAnalysisContext → taskIdGroups
- 도메인 기준 그룹핑 (useMemo)
- 각 도메인 내 ticket을 Milestone 컬럼에 배치
- 필터 적용으로 카드 필터링

### 1.2 기존 코드 재사용
- SbfTicket, TaskIdGroup 모델
- SbfAnalysisContext (데이터 소스)
- Milestone 파싱 결과 (milestone.standardName, sbfAnalysisStatus)
- TabNavigation, App.tsx (탭 추가만)

## 2. 데이터 모델

### 2.1 도메인 그룹
```typescript
interface DomainGroup {
  domain: string;
  totalTickets: number;
  tickets: SbfTicket[];
}
```

### 2.2 칸반 컬럼 정의
```typescript
const KANBAN_COLUMNS = [
  { id: 'waiting', label: '대기' },
  { id: 'flow_draft', label: 'Flow 초안' },
  { id: 'flow_detail', label: 'Flow 상세' },
  { id: 'flow_supplement', label: 'Flow 상세보완' },
  { id: 'sb_v02', label: 'SB v0.2' },
  { id: 'sb_v08', label: 'SB v0.8' },
  { id: 'sb_v10', label: 'SB v1.0' },
  { id: 'figma', label: 'Figma' },
  { id: 'completed', label: '최종완료' },
] as const;
```

### 2.3 카드 배치 로직
```typescript
function getColumnForTicket(ticket: SbfTicket): { columnId: string; isRevise: boolean } {
  // 1. 최종완료 → completed
  if (ticket.sbfAnalysisStatus === '최종완료') return { columnId: 'completed', isRevise: false };
  
  // 2. 대기/향후/일정미지정 → waiting
  if (['대기', '향후계획', '일정미지정'].includes(ticket.sbfAnalysisStatus)) {
    return { columnId: 'waiting', isRevise: false };
  }
  
  // 3. Revise 매핑
  const reviseMapped = REVISE_MAPPING[ticket.milestone.standardName];
  if (reviseMapped) return { columnId: reviseMapped, isRevise: true };
  
  // 4. 일반 Milestone 매핑
  const columnId = MILESTONE_TO_COLUMN[ticket.milestone.standardName];
  if (columnId) return { columnId, isRevise: false };
  
  // 5. 기타 → waiting
  return { columnId: 'waiting', isRevise: false };
}
```

### 2.4 Revise 매핑
```typescript
const REVISE_MAPPING: Record<string, string> = {
  'Flow Revise': 'flow_supplement',  // Flow 상세보완 컬럼에 배치
  'SB Revise': 'sb_v10',            // SB v1.0 컬럼에 배치
  'Figma Revise': 'figma',          // Figma 컬럼에 배치
};
```

### 2.5 Milestone → 컬럼 매핑
```typescript
const MILESTONE_TO_COLUMN: Record<string, string> = {
  'Flow 초안': 'flow_draft',
  'Flow 상세': 'flow_detail',
  'Flow 상세보완': 'flow_supplement',
  'SB v0.2': 'sb_v02',
  'SB v0.8': 'sb_v08',
  'SB v1.0': 'sb_v10',
  'Figma': 'figma',
};
```

## 3. UI 컴포넌트 설계

### 3.1 DomainKanbanView (src/components/views/DomainKanbanView.tsx)
- 메인 뷰 컴포넌트
- 필터 영역 + 도메인 목록 (세로 나열)
- SbfAnalysisContext에서 taskIdGroups 소비
- 도메인 그룹핑 및 정렬 로직 포함

### 3.2 KanbanFilter (내부 컴포넌트)
- WBS 담당자, SKT/B 담당자, 업무 ID, 요약 검색
- 칸반 전체에 공통 적용
- 필터 초기화 버튼

### 3.3 DomainKanbanSection (내부 컴포넌트)
- 단일 도메인의 칸반보드
- 헤더 (도메인명 + ticket 수 + 접기/펼치기)
- 9개 컬럼 (flex, 가로 스크롤)
- 접힌 상태에서 내부 렌더링 스킵

### 3.4 KanbanColumn (내부 컴포넌트)
- 단일 컬럼 (컬럼 헤더 + 카드 목록)
- 세로로 카드 쌓기
- 컬럼 헤더에 카드 수 표시
- 최소 너비 150px

### 3.5 KanbanCard (내부 컴포넌트)
- 기본: Jira Key + 업무 ID
- Revise 뱃지 (해당 시)
- 클릭 시 세부 정보 팝업/패널

### 3.6 CardDetailPanel (내부 컴포넌트)
- 선택된 카드의 세부 정보 표시
- 표시 항목: 요약, WBS 담당자, SKT/B 담당자, 계획시작일, 계획종료일, SKT/B점검일, 원본상태, 분석상태, Track
- 외부 클릭 시 닫기

## 4. 상태 관리

- 도메인 접기/펼치기: 로컬 state (Set<string>)
- 필터: 로컬 state (각 필터 항목별)
- 선택된 카드: 로컬 state (선택된 ticket key 또는 null)
- 데이터: SbfAnalysisContext에서 가져옴 (추가 Context 불필요)

## 5. 스타일

- 카드: 회색 계열 (bg-gray-100, border-gray-200)
- Revise 뱃지: 작은 태그 (bg-orange-100 text-orange-700)
- 컬럼 헤더: 고정, 컬럼별 카드 수 표시
- 컬럼 최소 너비: 150px
- 가로 스크롤: overflow-x-auto
- 도메인 헤더: 접기/펼치기 아이콘 포함

## 6. 파일 구조

```
src/components/views/DomainKanbanView.tsx  (메인 뷰 + 내부 컴포넌트)
```

단일 파일로 구성. 내부 컴포넌트(KanbanFilter, DomainKanbanSection, KanbanColumn, KanbanCard, CardDetailPanel)는 동일 파일 내에 정의. 필요 시 분리.
