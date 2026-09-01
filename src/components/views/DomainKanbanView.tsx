import { useMemo, useState } from 'react';
import { useSbfAnalysis } from '../../context/SbfAnalysisContext';
import type { SbfTicket } from '../../core/sbf/types';
import { resolveColumn, getColumnHeaderBg, getStatusBadgeStyle } from '../../core/sbf/milestoneColors';

// ===== 칸반 컬럼 정의 =====

const KANBAN_COLUMNS = [
  { id: 'waiting', label: '대기' },
  { id: 'flow_draft', label: 'Flow 초안' },
  { id: 'flow_detail', label: 'Flow 상세' },
  { id: 'flow_supplement', label: 'Flow 상세보완' },
  { id: 'sb_v02', label: 'SB v0.2' },
  { id: 'sb_v08', label: 'SB v0.8' },
  { id: 'sb_v10', label: 'SB v1.0' },
  { id: 'figma', label: 'Figma' },
] as const;

// ===== Types =====

interface CardData {
  ticket: SbfTicket;
  columnId: string;
  isRevise: boolean;
}

interface TaskIdRow {
  taskId: string;
  columns: Map<string, CardData[]>;
}

interface DomainGroup {
  domain: string;
  totalTickets: number;
  taskIdRows: TaskIdRow[];
}

interface FilterState {
  wbsAssignee: string;
  sktbAssignee: string;
  sbfTaskId: string;
}

const EMPTY_FILTER: FilterState = {
  wbsAssignee: '',
  sktbAssignee: '',
  sbfTaskId: '',
};

// ===== 상태/마일스톤 토글 필터 =====

interface StatusFilterChip {
  id: string;
  label: string;
  type: 'originalStatus' | 'milestone';
  matchValue: string;
  defaultOn: boolean;
  colorOn: string;
  colorOff: string;
}

const STATUS_FILTER_CHIPS: StatusFilterChip[] = [
  // ----- 상태(엑셀 원본) -----
  { id: 'in_progress', label: '진행중', type: 'originalStatus', matchValue: '진행중', defaultOn: true, colorOn: 'bg-green-500 text-white', colorOff: 'bg-white text-green-700 border-green-300' },
  { id: 'waiting', label: '대기', type: 'originalStatus', matchValue: '대기', defaultOn: true, colorOn: 'bg-gray-500 text-white', colorOff: 'bg-white text-gray-600 border-gray-300' },
  { id: 'completed', label: '최종완료', type: 'originalStatus', matchValue: '최종완료', defaultOn: false, colorOn: 'bg-blue-500 text-white', colorOff: 'bg-white text-blue-600 border-blue-300' },
  { id: 'excluded', label: '제외', type: 'originalStatus', matchValue: '제외', defaultOn: false, colorOn: 'bg-red-500 text-white', colorOff: 'bg-white text-red-600 border-red-300' },
  { id: 'inspection_done', label: '검수완료', type: 'originalStatus', matchValue: '검수완료', defaultOn: false, colorOn: 'bg-indigo-500 text-white', colorOff: 'bg-white text-indigo-600 border-indigo-300' },
  { id: 'work_done', label: '작업완료', type: 'originalStatus', matchValue: '작업완료', defaultOn: false, colorOn: 'bg-teal-500 text-white', colorOff: 'bg-white text-teal-700 border-teal-300' },
  { id: 'site_review_done', label: '현장대리인검토완료', type: 'originalStatus', matchValue: '현장대리인검토완료', defaultOn: false, colorOn: 'bg-sky-500 text-white', colorOff: 'bg-white text-sky-700 border-sky-300' },
  { id: 'exclusion_review', label: '제외검토중', type: 'originalStatus', matchValue: '제외검토중', defaultOn: false, colorOn: 'bg-orange-400 text-white', colorOff: 'bg-white text-orange-700 border-orange-300' },
  { id: 'schedule_changing', label: '일정변경중', type: 'originalStatus', matchValue: '일정변경중', defaultOn: false, colorOn: 'bg-amber-500 text-white', colorOff: 'bg-white text-amber-700 border-amber-300' },
  { id: 'cancelled', label: '취소', type: 'originalStatus', matchValue: '취소', defaultOn: false, colorOn: 'bg-gray-600 text-white', colorOff: 'bg-white text-gray-700 border-gray-400' },
  // ----- Milestone(Revise) -----
  { id: 'flow_revise', label: 'Flow Revise', type: 'milestone', matchValue: 'Flow Revise', defaultOn: false, colorOn: 'bg-orange-500 text-white', colorOff: 'bg-white text-orange-700 border-orange-300' },
  { id: 'sb_revise', label: 'SB Revise', type: 'milestone', matchValue: 'SB Revise', defaultOn: false, colorOn: 'bg-orange-500 text-white', colorOff: 'bg-white text-orange-700 border-orange-300' },
  { id: 'figma_revise', label: 'Figma Revise', type: 'milestone', matchValue: 'Figma Revise', defaultOn: false, colorOn: 'bg-orange-500 text-white', colorOff: 'bg-white text-orange-700 border-orange-300' },
];

const DEFAULT_ACTIVE_CHIPS = new Set(STATUS_FILTER_CHIPS.filter(c => c.defaultOn).map(c => c.id));

/** 필터 칩 그룹 정의 (렌더링 순서/라벨). 모든 상태는 엑셀 원본 기준으로 매칭하며, 상태와 Milestone을 분리 표시한다. */
const CHIP_GROUPS: { key: string; label: string; type: StatusFilterChip['type'] }[] = [
  { key: 'status', label: '상태(엑셀)', type: 'originalStatus' },
  { key: 'milestone', label: 'Milestone', type: 'milestone' },
];

// ===== Filter Panel =====

function FilterPanel({
  filter,
  onChange,
  onReset,
}: {
  filter: FilterState;
  onChange: (f: FilterState) => void;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="text"
        placeholder="WBS 담당자"
        value={filter.wbsAssignee}
        onChange={(e) => onChange({ ...filter, wbsAssignee: e.target.value })}
        className="rounded border border-gray-300 px-2 py-1 text-sm focus:border-blue-400 focus:outline-none"
      />
      <input
        type="text"
        placeholder="SKT/B 담당자"
        value={filter.sktbAssignee}
        onChange={(e) => onChange({ ...filter, sktbAssignee: e.target.value })}
        className="rounded border border-gray-300 px-2 py-1 text-sm focus:border-blue-400 focus:outline-none"
      />
      <input
        type="text"
        placeholder="업무 ID"
        value={filter.sbfTaskId}
        onChange={(e) => onChange({ ...filter, sbfTaskId: e.target.value })}
        className="rounded border border-gray-300 px-2 py-1 text-sm focus:border-blue-400 focus:outline-none"
      />
      <button
        type="button"
        onClick={onReset}
        className="rounded bg-gray-200 px-2 py-1 text-sm text-gray-700 hover:bg-gray-300"
      >
        필터 초기화
      </button>
    </div>
  );
}

// ===== Card Active Border Color (칸반 전용) =====

function getCardActiveBorderColor(columnId: string): string {
  switch (columnId) {
    case 'waiting': return 'border-gray-400 bg-gray-50';
    case 'flow_draft':
    case 'flow_detail':
    case 'flow_supplement': return 'border-purple-400 bg-purple-50';
    case 'sb_v02':
    case 'sb_v08':
    case 'sb_v10': return 'border-orange-400 bg-orange-50';
    case 'figma': return 'border-green-400 bg-green-50';
    default: return 'border-gray-400 bg-gray-50';
  }
}

// ===== Status Badge Style: 공용 함수(milestoneColors) 사용 =====

// ===== Kanban Card =====

function KanbanCard({
  card,
  isSelected,
  onSelect,
}: {
  card: CardData;
  isSelected: boolean;
  onSelect: (key: string | null) => void;
}) {
  const { ticket, columnId, isRevise } = card;
  const isCompleted = ticket.sbfAnalysisStatus === '최종완료';
  const isExcluded = ticket.sbfAnalysisStatus === '제외';
  const isActiveMilestone = ticket.sbfAnalysisStatus === '진행중' || ticket.sbfAnalysisStatus === '대기';

  let cardClass: string;
  if (isSelected) {
    cardClass = 'border-blue-400 bg-blue-50';
  } else if (isExcluded) {
    cardClass = 'border-gray-200 bg-gray-50 opacity-50';
  } else if (isCompleted) {
    cardClass = 'border-gray-200 bg-gray-50 opacity-60';
  } else if (isActiveMilestone) {
    const activeBorder = getCardActiveBorderColor(columnId);
    cardClass = `${activeBorder}`;
  } else {
    cardClass = 'border-gray-200 bg-white hover:border-gray-300';
  }

  const borderWidth = isActiveMilestone && !isSelected ? 'border-2' : 'border';

  return (
    <div
      className={`cursor-pointer rounded ${borderWidth} px-1.5 py-1 text-[11px] ${cardClass}`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(isSelected ? null : ticket.jiraKey || ticket.id);
      }}
    >
      <div className="flex flex-wrap items-center gap-1">
        {isRevise && (
          <span className="rounded bg-orange-100 px-1 py-0.5 text-[10px] font-semibold text-orange-700">
            {ticket.milestone.standardName}
          </span>
        )}
        <span className={`rounded px-1 py-0.5 text-[10px] font-semibold ${getStatusBadgeStyle(ticket.originalStatus?.trim() || ticket.sbfAnalysisStatus)}`}>
          {ticket.originalStatus?.trim() || ticket.sbfAnalysisStatus}
        </span>
        <span className={`truncate ${isCompleted || isExcluded ? 'text-gray-400' : 'text-gray-700'}`}>
          {ticket.jiraKey || ticket.id}
        </span>
      </div>
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-gray-500">{label}: </span>
      <span className="font-medium text-gray-800">{value}</span>
    </div>
  );
}

// ===== Domain Kanban Matrix =====

function DomainKanbanMatrix({
  group,
  isCollapsed,
  onToggle,
  selectedTicketKey,
  onSelectTicket,
}: {
  group: DomainGroup;
  isCollapsed: boolean;
  onToggle: () => void;
  selectedTicketKey: string | null;
  onSelectTicket: (key: string | null) => void;
}) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white">
      {/* Domain header */}
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-gray-50"
      >
        <span className="text-sm text-gray-500">{isCollapsed ? '▶' : '▼'}</span>
        <span className="text-base font-semibold text-gray-800">{group.domain}</span>
        <span className="text-sm text-gray-500">({group.totalTickets}건)</span>
      </button>

      {/* Matrix: 왼쪽 업무ID + 오른쪽 컬럼별 카드 */}
      {!isCollapsed && (
        <div className="overflow-auto px-2 pb-2" style={{ maxHeight: 'calc(100vh - 200px)' }}>
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-20 bg-white">
              <tr>
                <th className="sticky left-0 z-30 min-w-[80px] bg-white px-2 py-2 text-left text-sm font-bold text-gray-700 border-b-2 border-gray-300">
                  업무 ID
                </th>
                {KANBAN_COLUMNS.map((col) => {
                  const headerBg = getColumnHeaderBg(col.id);
                  return (
                    <th
                      key={col.id}
                      className={`min-w-[140px] px-1 py-2 text-center text-sm font-bold text-gray-700 border-b-2 ${headerBg}`}
                    >
                      {col.label}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {group.taskIdRows.map((row) => (
                <tr key={row.taskId} className="border-b border-gray-100 hover:bg-gray-50/50">
                  <td className="sticky left-0 z-10 bg-white px-2 py-1 text-[11px] font-medium text-gray-800 border-r border-gray-100 whitespace-nowrap">
                    {row.taskId}
                  </td>
                  {KANBAN_COLUMNS.map((col) => {
                    const cards = row.columns.get(col.id) ?? [];
                    return (
                      <td key={col.id} className="px-1 py-1 align-top">
                        <div className="flex flex-col gap-0.5">
                          {cards.map((card) => {
                            const key = card.ticket.jiraKey || card.ticket.id;
                            return (
                              <KanbanCard
                                key={key}
                                card={card}
                                isSelected={selectedTicketKey === key}
                                onSelect={onSelectTicket}
                              />
                            );
                          })}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ===== Main View =====

export default function DomainKanbanView() {
  const { taskIdGroups, isReady } = useSbfAnalysis();

  const [collapsedDomains, setCollapsedDomains] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<FilterState>(EMPTY_FILTER);
  const [selectedTicketKey, setSelectedTicketKey] = useState<string | null>(null);
  const [activeChips, setActiveChips] = useState<Set<string>>(DEFAULT_ACTIVE_CHIPS);

  function toggleChip(chipId: string) {
    setActiveChips((prev) => {
      const next = new Set(prev);
      if (next.has(chipId)) next.delete(chipId);
      else next.add(chipId);
      return next;
    });
  }

  // 상태/마일스톤 필터 매칭
  function matchesStatusFilter(ticket: SbfTicket): boolean {
    if (activeChips.size === 0) return true;

    for (const chip of STATUS_FILTER_CHIPS) {
      if (!activeChips.has(chip.id)) continue;
      if (chip.type === 'originalStatus' && (ticket.originalStatus?.trim() || ticket.sbfAnalysisStatus) === chip.matchValue) return true;
      if (chip.type === 'milestone' && ticket.milestone.standardName === chip.matchValue) return true;
    }
    return false;
  }

  const hasFilter =
    filter.wbsAssignee !== '' ||
    filter.sktbAssignee !== '' ||
    filter.sbfTaskId !== '';

  function matchesFilter(ticket: SbfTicket): boolean {
    if (!matchesStatusFilter(ticket)) return false;

    if (!hasFilter) return true;
    const wbs = filter.wbsAssignee.toLowerCase();
    const sktb = filter.sktbAssignee.toLowerCase();
    const taskId = filter.sbfTaskId.toLowerCase();

    if (wbs && !ticket.wbsAssignee.toLowerCase().includes(wbs)) return false;
    if (sktb && !ticket.sktbAssignee.toLowerCase().includes(sktb)) return false;
    if (taskId && !ticket.sbfTaskId.toLowerCase().includes(taskId)) return false;
    return true;
  }

  // Domain grouping with taskId rows
  const domainGroups = useMemo<DomainGroup[]>(() => {
    if (taskIdGroups.length === 0) return [];

    const domainMap = new Map<string, Map<string, SbfTicket[]>>();

    for (const group of taskIdGroups) {
      const domain = group.domain || '미지정';
      if (!domainMap.has(domain)) domainMap.set(domain, new Map());
      const taskMap = domainMap.get(domain)!;

      for (const ticket of group.tickets) {
        if (!matchesFilter(ticket)) continue;
        const tid = ticket.sbfTaskId || '미지정';
        if (!taskMap.has(tid)) taskMap.set(tid, []);
        taskMap.get(tid)!.push(ticket);
      }
    }

    return Array.from(domainMap.entries())
      .filter(([, taskMap]) => {
        for (const tickets of taskMap.values()) {
          if (tickets.length > 0) return true;
        }
        return false;
      })
      .map(([domain, taskMap]) => {
        let totalTickets = 0;
        const taskIdRows: TaskIdRow[] = [];

        for (const [taskId, tickets] of taskMap.entries()) {
          if (tickets.length === 0) continue;
          totalTickets += tickets.length;

          const columns = new Map<string, CardData[]>();
          for (const col of KANBAN_COLUMNS) {
            columns.set(col.id, []);
          }
          for (const ticket of tickets) {
            const { columnId, isRevise } = resolveColumn(ticket.milestone.standardName, ticket.sbfAnalysisStatus);
            const arr = columns.get(columnId);
            if (arr) {
              arr.push({ ticket, columnId, isRevise });
            } else {
              columns.get('waiting')!.push({ ticket, columnId: 'waiting', isRevise: false });
            }
          }
          taskIdRows.push({ taskId, columns });
        }

        taskIdRows.sort((a, b) => a.taskId.localeCompare(b.taskId, 'ko'));

        return { domain, totalTickets, taskIdRows };
      })
      .sort((a, b) => {
        if (a.domain === '미지정') return 1;
        if (b.domain === '미지정') return -1;
        return a.domain.localeCompare(b.domain, 'ko');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskIdGroups, filter, activeChips]);

  function toggleDomain(domain: string) {
    setCollapsedDomains((prev) => {
      const next = new Set(prev);
      if (next.has(domain)) next.delete(domain);
      else next.add(domain);
      return next;
    });
  }

  function handleResetFilter() {
    setFilter(EMPTY_FILTER);
  }

  function handleBackgroundClick() {
    if (selectedTicketKey) setSelectedTicketKey(null);
  }

  if (!isReady) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900">도메인 칸반보드</h2>
        <p className="mt-2 text-sm text-gray-500">파일을 업로드하면 칸반보드가 표시됩니다.</p>
      </div>
    );
  }

  if (domainGroups.length === 0 && !hasFilter && activeChips.size === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900">도메인 칸반보드</h2>
        <p className="mt-2 text-sm text-gray-500">표시할 데이터가 없습니다.</p>
      </div>
    );
  }

  const totalTickets = domainGroups.reduce((s, g) => s + g.totalTickets, 0);

  // 선택된 티켓 찾기
  let selectedTicket: SbfTicket | null = null;
  if (selectedTicketKey) {
    for (const group of domainGroups) {
      for (const row of group.taskIdRows) {
        for (const cards of row.columns.values()) {
          const found = cards.find(c => (c.ticket.jiraKey || c.ticket.id) === selectedTicketKey);
          if (found) { selectedTicket = found.ticket; break; }
        }
        if (selectedTicket) break;
      }
      if (selectedTicket) break;
    }
  }

  return (
    <div className="flex flex-col" onClick={handleBackgroundClick}>
      {/* 상단 고정 영역 */}
      <div className="shrink-0 space-y-2 pb-2">
        <h2 className="text-lg font-semibold text-gray-900">도메인 칸반보드</h2>
        <p className="text-sm text-gray-500">
          {domainGroups.length}개 도메인, 총 {totalTickets}건
        </p>

        {/* 전체 펼치기/닫기 */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCollapsedDomains(new Set())}
            className="rounded border border-gray-300 px-3 py-1 text-sm hover:bg-gray-50"
          >
            전체 펼치기
          </button>
          <button
            type="button"
            onClick={() => setCollapsedDomains(new Set(domainGroups.map(g => g.domain)))}
            className="rounded border border-gray-300 px-3 py-1 text-sm hover:bg-gray-50"
          >
            전체 닫기
          </button>
        </div>

        {/* 필터 칩: 그룹별로 구분 (상태 / 원본 상태 / Milestone) */}
        <div className="flex flex-col gap-1.5 rounded-md border border-gray-200 bg-gray-50/60 p-2">
          {CHIP_GROUPS.map((grp) => (
            <div key={grp.key} className="flex flex-wrap items-center gap-1.5">
              <span className="w-24 shrink-0 text-xs font-semibold text-gray-500">{grp.label}</span>
              {STATUS_FILTER_CHIPS.filter((c) => c.type === grp.type).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => toggleChip(chip.id)}
                  className={`rounded border px-3 py-1 text-sm font-medium transition-colors ${
                    activeChips.has(chip.id) ? chip.colorOn : chip.colorOff
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          ))}
        </div>

        {/* Filter */}
        <FilterPanel filter={filter} onChange={setFilter} onReset={handleResetFilter} />

        {/* Selected card detail panel */}
        {selectedTicket && (
          <div
            className="rounded-lg border border-blue-200 bg-blue-50/50 p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-3 lg:grid-cols-4">
                <DetailItem label="Jira Key" value={selectedTicket.jiraKey || selectedTicket.id} />
                <DetailItem label="업무 ID" value={selectedTicket.sbfTaskId} />
                <DetailItem label="Milestone" value={selectedTicket.milestone.standardName} />
                <DetailItem label="원본상태" value={selectedTicket.originalStatus} />
                <DetailItem label="분석상태" value={selectedTicket.sbfAnalysisStatus} />
                <DetailItem label="WBS 담당자" value={selectedTicket.wbsAssignee} />
                <DetailItem label="SKT/B 담당자" value={selectedTicket.sktbAssignee} />
                <DetailItem label="계획시작일" value={selectedTicket.planStartDate ?? '-'} />
                <DetailItem label="계획종료일" value={selectedTicket.planEndDate ?? '-'} />
                <DetailItem label="SKT/B점검일" value={selectedTicket.inspectionDate ?? '-'} />
                <DetailItem label="Track" value={selectedTicket.track} />
              </div>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setSelectedTicketKey(null); }}
                className="ml-2 shrink-0 rounded px-2 py-1 text-xs text-blue-600 hover:bg-blue-100"
              >
                닫기
              </button>
            </div>
            <div className="mt-2 text-xs text-gray-700">
              <span className="font-medium">요약:</span> {selectedTicket.summary}
            </div>
          </div>
        )}
      </div>

      {/* 하단 스크롤 영역: 도메인 섹션들 */}
      <div className="overflow-y-auto space-y-3" style={{ maxHeight: 'calc(100vh - 280px)' }}>
        {domainGroups.length === 0 && (hasFilter || activeChips.size > 0) && (
          <div className="rounded-lg border border-gray-200 bg-white p-4">
            <p className="text-sm text-gray-500">필터 조건에 맞는 데이터가 없습니다.</p>
          </div>
        )}

        {domainGroups.map((group) => (
          <DomainKanbanMatrix
            key={group.domain}
            group={group}
            isCollapsed={collapsedDomains.has(group.domain)}
            onToggle={() => toggleDomain(group.domain)}
            selectedTicketKey={selectedTicketKey}
            onSelectTicket={setSelectedTicketKey}
          />
        ))}
      </div>
    </div>
  );
}
