import { useMemo, useState } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useSbfAnalysis } from '../../context/SbfAnalysisContext';
import type { TaskIdGroup, SbfTicket, IdType, SbfAnalysisStatus, WarningType } from '../../core/sbf/types';

// ===== 유틸리티 =====

function idTypeLabel(idType: IdType): string {
  switch (idType) {
    case 'SBF_DETAIL_ID': return '상세설계';
    case 'UPPER_PLANNING_ID': return '상위기획';
    case 'UNKNOWN_ID': return '미분류';
    case 'MISSING_ID': return '미지정';
  }
}

function statusColor(status: SbfAnalysisStatus): string {
  switch (status) {
    case '최종완료': return 'bg-green-100 text-green-800';
    case '진행중': return 'bg-blue-100 text-blue-800';
    case '대기': return 'bg-yellow-100 text-yellow-800';
    case '제외': return 'bg-gray-100 text-gray-600';
    case '날짜검증필요': return 'bg-red-100 text-red-800';
    case '향후계획': return 'bg-purple-100 text-purple-800';
    case '일정미지정': return 'bg-orange-100 text-orange-800';
  }
}

function generateSummaryText(group: TaskIdGroup): string {
  const milestone = group.currentMilestone ?? '미정';
  const milestoneText = milestone === '최종완료'
    ? '모든 단계가 완료'
    : `현재 ${milestone} 단계가 진행 중`;
  return `${milestoneText}이며, 전체 ${group.totalCount}건 중 ${group.completedCount}건이 완료되었습니다.`;
}

// ===== 메인 뷰 (Task 2.3) =====

export default function SBFTaskIdView() {
  const { taskIdGroups, selectedTaskId, setSelectedTaskId, selectedGroup, isReady } = useSbfAnalysis();
  const [milestoneFilter, setMilestoneFilter] = useState<string | null>(null);

  const filteredTickets = useMemo(() => {
    if (!milestoneFilter || !selectedGroup) return selectedGroup?.tickets ?? [];
    return selectedGroup.tickets.filter(t => t.milestone.standardName === milestoneFilter);
  }, [selectedGroup, milestoneFilter]);
  if (!isReady) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900">SBF 업무 ID 분석</h2>
        <p className="mt-2 text-sm text-gray-500">파일을 업로드하면 분석 결과가 표시됩니다.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900">SBF 업무 ID 분석</h2>
        <span className="text-xs text-gray-500">총 {taskIdGroups.length}개 업무 ID</span>
      </div>

      {/* 업무 ID 목록 테이블 (Task 2.4) */}
      <TaskIdListTable
        groups={taskIdGroups}
        selectedTaskId={selectedTaskId}
        onSelect={setSelectedTaskId}
      />

      {/* 선택된 업무 ID 상세 (Task 2.5 + 2.6 + 3.1 + 3.2 + 3.3 + 3.4) */}
      {selectedGroup ? (
        <div className="space-y-4">
          <TaskIdKpiSummary group={selectedGroup} />
          <MonthlyDistChart group={selectedGroup} />
          <WbsAssigneeSection group={selectedGroup} />
          <SktbAssigneeSection group={selectedGroup} />
          <WarningSection group={selectedGroup} />

          {/* Milestone 필터 인디케이터 */}
          {milestoneFilter && (
            <div className="flex items-center gap-2 text-sm text-blue-700 bg-blue-50 rounded px-3 py-1.5">
              <span>Milestone 필터: <strong>{milestoneFilter}</strong></span>
              <button onClick={() => setMilestoneFilter(null)} className="text-xs underline">해제</button>
            </div>
          )}

          <TicketDetailTable tickets={filteredTickets} />
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-8 text-center">
          <p className="text-sm text-gray-500">업무 ID를 선택하면 상세 정보가 표시됩니다.</p>
        </div>
      )}
    </div>
  );
}

// ===== 업무 ID 목록 테이블 (Task 2.4) =====

function TaskIdListTable({
  groups,
  selectedTaskId,
  onSelect,
}: {
  groups: TaskIdGroup[];
  selectedTaskId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState('');

  const columns = useMemo<ColumnDef<TaskIdGroup, unknown>[]>(() => [
    { accessorKey: 'taskId', header: '업무 ID', size: 120 },
    { accessorKey: 'taskName', header: '업무명', size: 180 },
    {
      accessorKey: 'idType',
      header: 'ID 유형',
      size: 80,
      cell: ({ getValue }) => idTypeLabel(getValue() as IdType),
    },
    { accessorKey: 'domain', header: '도메인', size: 100 },
    {
      id: 'track',
      header: 'Track',
      size: 100,
      accessorFn: (row) => row.tracks.join(', ') || '미지정',
    },
    {
      id: 'currentMilestone',
      header: '현재 Milestone',
      size: 120,
      accessorFn: (row) => row.currentMilestone ?? '-',
    },
    { accessorKey: 'totalCount', header: '총건수', size: 60 },
    { accessorKey: 'completedCount', header: '완료', size: 50 },
    { accessorKey: 'inProgressCount', header: '진행중', size: 60 },
    { accessorKey: 'waitingCount', header: '대기', size: 50 },
    { accessorKey: 'excludedCount', header: '제외', size: 50 },
    { accessorKey: 'delayedCount', header: '지연', size: 50 },
    {
      id: 'completionRatePercent',
      header: '완료율(%)',
      size: 80,
      accessorFn: (row) => Math.round(row.completionRate * 100),
      cell: ({ getValue }) => `${getValue()}%`,
    },
    {
      id: 'warningCount',
      header: '경고',
      size: 50,
      accessorFn: (row) => row.warnings.length,
      cell: ({ getValue }) => {
        const count = getValue() as number;
        if (count === 0) return <span className="text-gray-400">-</span>;
        return (
          <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
            {count}
          </span>
        );
      },
    },
  ], []);

  const table = useReactTable({
    data: groups,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  return (
    <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
      {/* Search */}
      <div className="px-4 py-3 border-b border-gray-100">
        <input
          type="text"
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          placeholder="업무 ID, 업무명, 도메인 검색..."
          className="w-full max-w-sm rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      {/* Table with fixed header and scroll */}
      <div className="overflow-auto max-h-[600px]">
        <table className="min-w-full text-sm">
          <thead className="sticky top-0 z-10 bg-gray-50">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="bg-gray-50 border-b border-gray-200">
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    className="px-3 py-2 text-left font-medium text-gray-600 whitespace-nowrap cursor-pointer select-none hover:bg-gray-100"
                    onClick={header.column.getToggleSortingHandler()}
                    style={{ width: header.getSize() }}
                  >
                    <div className="flex items-center gap-1">
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                      {header.column.getIsSorted() === 'asc' && ' ▲'}
                      {header.column.getIsSorted() === 'desc' && ' ▼'}
                    </div>
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => {
              const isSelected = row.original.taskId === selectedTaskId;
              return (
                <tr
                  key={row.id}
                  className={`border-b border-gray-100 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-50 hover:bg-blue-100'
                      : 'hover:bg-gray-50'
                  }`}
                  onClick={() => onSelect(isSelected ? null : row.original.taskId)}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-2 whitespace-nowrap">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

    </div>
  );
}

// ===== 선택 업무 ID 요약 KPI (Task 2.5) =====

function TaskIdKpiSummary({ group }: { group: TaskIdGroup }) {
  const summaryText = generateSummaryText(group);
  const trackText = group.tracks.length > 0 ? group.tracks.join(', ') : '미지정';

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 space-y-4">
      {/* 기본 정보 */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div>
          <span className="text-xs text-gray-500">업무 ID</span>
          <p className="text-sm font-semibold text-gray-900">{group.taskId}</p>
        </div>
        <div>
          <span className="text-xs text-gray-500">업무명</span>
          <p className="text-sm font-medium text-gray-900">{group.taskName}</p>
        </div>
        <div>
          <span className="text-xs text-gray-500">ID 유형</span>
          <p className="text-sm text-gray-700">{idTypeLabel(group.idType)}</p>
        </div>
        <div>
          <span className="text-xs text-gray-500">도메인</span>
          <p className="text-sm text-gray-700">{group.domain || '-'}</p>
        </div>
        <div>
          <span className="text-xs text-gray-500">Track</span>
          {trackText === '미지정' ? (
            <p className="text-sm italic text-orange-500">미지정</p>
          ) : (
            <p className="text-sm text-gray-700">{trackText}</p>
          )}
        </div>
      </div>

      {/* Milestone 상태 */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div>
          <span className="text-xs text-gray-500">마지막 완료</span>
          <p className="text-sm text-green-700">{group.lastCompletedMilestone ?? '-'}</p>
        </div>
        <div>
          <span className="text-xs text-gray-500">현재 Milestone</span>
          <p className="text-sm font-medium text-blue-700">{group.currentMilestone ?? '-'}</p>
        </div>
        <div>
          <span className="text-xs text-gray-500">다음 Milestone</span>
          <p className="text-sm text-gray-600">{group.nextMilestone ?? '-'}</p>
        </div>
      </div>

      {/* Ticket 집계 */}
      <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
        <KpiItem label="전체" value={group.totalCount} />
        <KpiItem label="완료" value={group.completedCount} color="text-green-700" />
        <KpiItem label="진행중" value={group.inProgressCount} color="text-blue-700" />
        <KpiItem label="대기" value={group.waitingCount} color="text-yellow-700" />
        <KpiItem label="제외" value={group.excludedCount} color="text-gray-500" />
      </div>

      {/* 한 줄 요약 */}
      <p className="text-sm text-gray-600 border-t border-gray-100 pt-3">{summaryText}</p>
    </div>
  );
}

function KpiItem({ label, value, color }: { label: string; value: number | string; color?: string }) {
  return (
    <div className="text-center">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-lg font-semibold ${color ?? 'text-gray-900'}`}>{value}</p>
    </div>
  );
}

// ===== 월별 Ticket 분포 차트 (Task 3.2) =====

const MONTHLY_DIST_COLORS: Record<string, string> = {
  '최종완료': '#10B981',
  '진행중': '#3B82F6',
  '대기': '#F59E0B',
  '제외': '#6B7280',
  '기타': '#8B5CF6',
};

interface MonthlyDistDataPoint {
  month: string;
  최종완료: number;
  진행중: number;
  대기: number;
  제외: number;
  기타: number;
}

function MonthlyDistChart({ group }: { group: TaskIdGroup }) {
  const data = useMemo<MonthlyDistDataPoint[]>(() => {
    const monthMap = new Map<string, MonthlyDistDataPoint>();

    for (const ticket of group.tickets) {
      const dateStr = ticket.planStartDate;
      let month: string;
      if (dateStr) {
        // Extract YYYY-MM from date string
        month = dateStr.substring(0, 7);
      } else {
        month = '미지정';
      }

      if (!monthMap.has(month)) {
        monthMap.set(month, { month, '최종완료': 0, '진행중': 0, '대기': 0, '제외': 0, '기타': 0 });
      }
      const point = monthMap.get(month)!;

      const status = ticket.sbfAnalysisStatus;
      if (status === '최종완료') point['최종완료']++;
      else if (status === '진행중') point['진행중']++;
      else if (status === '대기') point['대기']++;
      else if (status === '제외') point['제외']++;
      else point['기타']++;
    }

    // Sort by month
    return Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [group.tickets]);

  if (data.length === 0) {
    return null;
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <h3 className="text-sm font-semibold text-gray-700 mb-3">월별 Ticket 분포</h3>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 30, left: 0, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="month" tick={{ fontSize: 12 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="최종완료" stackId="a" fill={MONTHLY_DIST_COLORS['최종완료']} />
            <Bar dataKey="진행중" stackId="a" fill={MONTHLY_DIST_COLORS['진행중']} />
            <Bar dataKey="대기" stackId="a" fill={MONTHLY_DIST_COLORS['대기']} />
            <Bar dataKey="제외" stackId="a" fill={MONTHLY_DIST_COLORS['제외']} />
            <Bar dataKey="기타" stackId="a" fill={MONTHLY_DIST_COLORS['기타']} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ===== WBS 담당자별 분석 (Task 3.3) =====

interface AssigneeStat {
  assignee: string;
  total: number;
  completed: number;
  inProgress: number;
  waiting: number;
  excluded: number;
  completionRate: number;
}

function WbsAssigneeSection({ group }: { group: TaskIdGroup }) {
  const [selectedAssignee, setSelectedAssignee] = useState<string | null>(null);

  const stats = useMemo<AssigneeStat[]>(() => {
    const map = new Map<string, { total: number; completed: number; inProgress: number; waiting: number; excluded: number }>();
    for (const ticket of group.tickets) {
      const assignee = ticket.wbsAssignee;
      if (!map.has(assignee)) {
        map.set(assignee, { total: 0, completed: 0, inProgress: 0, waiting: 0, excluded: 0 });
      }
      const stat = map.get(assignee)!;
      stat.total++;
      switch (ticket.sbfAnalysisStatus) {
        case '최종완료': stat.completed++; break;
        case '진행중': stat.inProgress++; break;
        case '대기': case '향후계획': case '일정미지정': stat.waiting++; break;
        case '제외': stat.excluded++; break;
        default: break;
      }
    }
    return Array.from(map.entries())
      .map(([assignee, s]) => {
        const denominator = s.total - s.excluded;
        return {
          assignee,
          ...s,
          completionRate: denominator > 0 ? Math.round((s.completed / denominator) * 100) : 0,
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [group.tickets]);

  const selectedTickets = useMemo(() => {
    if (!selectedAssignee) return [];
    return group.tickets.filter((t) => t.wbsAssignee === selectedAssignee);
  }, [group.tickets, selectedAssignee]);

  return (
    <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100">
        <h3 className="text-sm font-semibold text-gray-700">WBS 담당자별 분석</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="px-3 py-2 text-left font-medium text-gray-600">WBS 담당자</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">총건수</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">완료</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">진행중</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">대기</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">제외</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">완료율(%)</th>
            </tr>
          </thead>
          <tbody>
            {stats.map((row) => {
              const isSelected = row.assignee === selectedAssignee;
              return (
                <tr
                  key={row.assignee}
                  className={`border-b border-gray-100 cursor-pointer transition-colors ${
                    isSelected ? 'bg-blue-50 hover:bg-blue-100' : 'hover:bg-gray-50'
                  }`}
                  onClick={() => setSelectedAssignee(isSelected ? null : row.assignee)}
                >
                  <td className="px-3 py-2">
                    {row.assignee === '미지정' ? (
                      <span className="italic text-orange-500 font-medium">미지정</span>
                    ) : (
                      row.assignee
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">{row.total}</td>
                  <td className="px-3 py-2 text-right text-green-700">{row.completed}</td>
                  <td className="px-3 py-2 text-right text-blue-700">{row.inProgress}</td>
                  <td className="px-3 py-2 text-right text-yellow-700">{row.waiting}</td>
                  <td className="px-3 py-2 text-right text-gray-500">{row.excluded}</td>
                  <td className="px-3 py-2 text-right font-medium">{row.completionRate}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Drill-down ticket list */}
      {selectedAssignee && selectedTickets.length > 0 && (
        <div className="border-t border-gray-200 px-4 py-3">
          <p className="text-xs text-gray-500 mb-2">
            {selectedAssignee === '미지정' ? (
              <span className="italic text-orange-500">미지정</span>
            ) : (
              <span className="font-medium">{selectedAssignee}</span>
            )}
            {' '}담당 Ticket ({selectedTickets.length}건)
          </p>
          <div className="overflow-x-auto max-h-60 overflow-y-auto">
            <table className="min-w-full text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-2 py-1 text-left font-medium text-gray-600">Jira Key</th>
                  <th className="px-2 py-1 text-left font-medium text-gray-600">요약</th>
                  <th className="px-2 py-1 text-left font-medium text-gray-600">Milestone</th>
                  <th className="px-2 py-1 text-left font-medium text-gray-600">분석상태</th>
                  <th className="px-2 py-1 text-left font-medium text-gray-600">계획종료일</th>
                  <th className="px-2 py-1 text-left font-medium text-gray-600">점검일</th>
                </tr>
              </thead>
              <tbody>
                {selectedTickets.map((ticket) => (
                  <tr key={ticket.id} className="border-b border-gray-100">
                    <td className="px-2 py-1 whitespace-nowrap">{ticket.jiraKey || '-'}</td>
                    <td className="px-2 py-1 max-w-[200px] truncate" title={ticket.summary}>
                      {ticket.summary}
                    </td>
                    <td className="px-2 py-1 whitespace-nowrap">{ticket.milestone.standardName}</td>
                    <td className="px-2 py-1 whitespace-nowrap">
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusColor(ticket.sbfAnalysisStatus)}`}>
                        {ticket.sbfAnalysisStatus}
                      </span>
                    </td>
                    <td className="px-2 py-1 whitespace-nowrap">{ticket.planEndDate ?? '-'}</td>
                    <td className="px-2 py-1 whitespace-nowrap">{ticket.inspectionDate ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ===== SKT/B 담당자별 분석 (Task 3.4) =====

interface SktbAssigneeStat {
  assignee: string;
  total: number;
  completed: number;
  inProgress: number;
  waiting: number;
  excluded: number;
  inspectionPending: number;
  avgDelayDays: number;
  completionRate: number;
}

function SktbAssigneeSection({ group }: { group: TaskIdGroup }) {
  const [selectedAssignee, setSelectedAssignee] = useState<string | null>(null);

  const today = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const stats = useMemo<SktbAssigneeStat[]>(() => {
    const map = new Map<string, {
      total: number; completed: number; inProgress: number; waiting: number; excluded: number;
      inspectionPending: number; delayDaysSum: number; delayCount: number;
    }>();

    for (const ticket of group.tickets) {
      const assignee = ticket.sktbAssignee;
      if (!map.has(assignee)) {
        map.set(assignee, { total: 0, completed: 0, inProgress: 0, waiting: 0, excluded: 0, inspectionPending: 0, delayDaysSum: 0, delayCount: 0 });
      }
      const stat = map.get(assignee)!;
      stat.total++;

      switch (ticket.sbfAnalysisStatus) {
        case '최종완료': stat.completed++; break;
        case '진행중': stat.inProgress++; break;
        case '대기': case '향후계획': case '일정미지정': stat.waiting++; break;
        case '제외': stat.excluded++; break;
        default: break;
      }

      // inspectionPending: planEndDate passed but no inspectionDate
      if (ticket.planEndDate && !ticket.inspectionDate && ticket.planEndDate < today && ticket.sbfAnalysisStatus !== '제외') {
        stat.inspectionPending++;
      }

      // avgDelayDays: average of delayDays where > 0
      if (ticket.delayDays !== null && ticket.delayDays > 0) {
        stat.delayDaysSum += ticket.delayDays;
        stat.delayCount++;
      }
    }

    return Array.from(map.entries())
      .map(([assignee, s]) => {
        const denominator = s.total - s.excluded;
        return {
          assignee,
          total: s.total,
          completed: s.completed,
          inProgress: s.inProgress,
          waiting: s.waiting,
          excluded: s.excluded,
          inspectionPending: s.inspectionPending,
          avgDelayDays: s.delayCount > 0 ? Math.round(s.delayDaysSum / s.delayCount) : 0,
          completionRate: denominator > 0 ? Math.round((s.completed / denominator) * 100) : 0,
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [group.tickets, today]);

  const selectedTickets = useMemo(() => {
    if (!selectedAssignee) return [];
    return group.tickets.filter((t) => t.sktbAssignee === selectedAssignee);
  }, [group.tickets, selectedAssignee]);

  return (
    <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100">
        <h3 className="text-sm font-semibold text-gray-700">SKT/B 담당자별 분석</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="px-3 py-2 text-left font-medium text-gray-600">SKT/B 담당자</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">총건수</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">완료</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">진행중</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">대기</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">제외</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">점검대기</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">완료율(%)</th>
            </tr>
          </thead>
          <tbody>
            {stats.map((row) => {
              const isSelected = row.assignee === selectedAssignee;
              return (
                <tr
                  key={row.assignee}
                  className={`border-b border-gray-100 cursor-pointer transition-colors ${
                    isSelected ? 'bg-blue-50 hover:bg-blue-100' : 'hover:bg-gray-50'
                  }`}
                  onClick={() => setSelectedAssignee(isSelected ? null : row.assignee)}
                >
                  <td className="px-3 py-2">
                    {row.assignee === '미지정' ? (
                      <span className="italic text-orange-500 font-medium">미지정</span>
                    ) : (
                      row.assignee
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">{row.total}</td>
                  <td className="px-3 py-2 text-right text-green-700">{row.completed}</td>
                  <td className="px-3 py-2 text-right text-blue-700">{row.inProgress}</td>
                  <td className="px-3 py-2 text-right text-yellow-700">{row.waiting}</td>
                  <td className="px-3 py-2 text-right text-gray-500">{row.excluded}</td>
                  <td className="px-3 py-2 text-right">
                    {row.inspectionPending > 0 ? (
                      <span className="text-red-600 font-medium">{row.inspectionPending}</span>
                    ) : (
                      <span className="text-gray-400">0</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right font-medium">{row.completionRate}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Drill-down ticket list */}
      {selectedAssignee && selectedTickets.length > 0 && (
        <div className="border-t border-gray-200 px-4 py-3">
          <p className="text-xs text-gray-500 mb-2">
            {selectedAssignee === '미지정' ? (
              <span className="italic text-orange-500">미지정</span>
            ) : (
              <span className="font-medium">{selectedAssignee}</span>
            )}
            {' '}담당 Ticket ({selectedTickets.length}건)
          </p>
          <div className="overflow-x-auto max-h-60 overflow-y-auto">
            <table className="min-w-full text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-2 py-1 text-left font-medium text-gray-600">Jira Key</th>
                  <th className="px-2 py-1 text-left font-medium text-gray-600">요약</th>
                  <th className="px-2 py-1 text-left font-medium text-gray-600">Milestone</th>
                  <th className="px-2 py-1 text-left font-medium text-gray-600">분석상태</th>
                  <th className="px-2 py-1 text-left font-medium text-gray-600">계획종료일</th>
                  <th className="px-2 py-1 text-left font-medium text-gray-600">점검일</th>

                </tr>
              </thead>
              <tbody>
                {selectedTickets.map((ticket) => (
                  <tr key={ticket.id} className="border-b border-gray-100">
                    <td className="px-2 py-1 whitespace-nowrap">{ticket.jiraKey || '-'}</td>
                    <td className="px-2 py-1 max-w-[200px] truncate" title={ticket.summary}>
                      {ticket.summary}
                    </td>
                    <td className="px-2 py-1 whitespace-nowrap">{ticket.milestone.standardName}</td>
                    <td className="px-2 py-1 whitespace-nowrap">
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusColor(ticket.sbfAnalysisStatus)}`}>
                        {ticket.sbfAnalysisStatus}
                      </span>
                    </td>
                    <td className="px-2 py-1 whitespace-nowrap">{ticket.planEndDate ?? '-'}</td>
                    <td className="px-2 py-1 whitespace-nowrap">{ticket.inspectionDate ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ===== 위험 및 데이터 품질 (Task 3.5) =====

const WARNING_TYPE_LABELS: Record<WarningType, string> = {
  missing_task_id: '업무ID 누락',
  missing_wbs_assignee: 'WBS 담당자 미지정',
  missing_sktb_assignee: 'SKT/B 담당자 미지정',
  completion_no_assignee: '점검+담당자 미지정',
  missing_start_date: '시작일 누락',
  missing_end_date: '종료일 누락',
  end_before_start: '종료일<시작일',
  inspection_before_start: '점검일<시작일',
  inspection_after_end: '점검 지연',
  milestone_reversal: '단계 역전',
  duplicate_jira_key: '중복 Jira Key',
  multi_track: '다중 Track',
  multi_domain: '다중 도메인',
  unclassified_milestone: 'Milestone 분류 불가',
  excluded_with_inspection: '제외+점검일 존재',
  missing_jira_key: 'Jira Key 누락',
  date_validation_needed: '날짜 검증 필요',
  unlinked_upper: '상위기획 미연결',
  unlinked_detail: '상세설계 미연결',
  assignee_schedule_overlap: '담당자 일정 중복',
};

interface OverlapData {
  role: string;
  overlapType: 'exact' | 'overlap';
  assignee: string;
  otherTaskId: string;
  otherJiraKey: string;
  otherSummary: string;
  otherStart: string;
  otherEnd: string;
}

function parseOverlapData(message: string): OverlapData | null {
  try {
    return JSON.parse(message);
  } catch {
    return null;
  }
}

function WarningSection({ group }: { group: TaskIdGroup }) {
  const [expandedTypes, setExpandedTypes] = useState<Set<WarningType>>(new Set());
  const [overlapFilter, setOverlapFilter] = useState<'all' | 'overlap' | 'exact'>('all');

  const groupedWarnings = useMemo(() => {
    const map = new Map<WarningType, typeof group.warnings>();
    for (const warning of group.warnings) {
      if (!map.has(warning.type)) map.set(warning.type, []);
      map.get(warning.type)!.push(warning);
    }
    // Sort by severity (critical first), then by count
    return Array.from(map.entries()).sort((a, b) => {
      const aSeverity = a[1][0].severity === 'critical' ? 0 : 1;
      const bSeverity = b[1][0].severity === 'critical' ? 0 : 1;
      if (aSeverity !== bSeverity) return aSeverity - bSeverity;
      return b[1].length - a[1].length;
    });
  }, [group.warnings]);

  const toggleType = (type: WarningType) => {
    setExpandedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  if (group.warnings.length === 0) {
    return (
      <div className="rounded-lg border border-green-200 bg-green-50 p-4">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-green-100 text-green-600 text-xs">✓</span>
          <h3 className="text-sm font-semibold text-green-700">위험 및 데이터 품질</h3>
        </div>
        <p className="mt-1 text-sm text-green-600">데이터 품질 문제 없음</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-700">위험 및 데이터 품질</h3>
        <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
          {group.warnings.length}건
        </span>
      </div>
      <div className="divide-y divide-gray-100">
        {groupedWarnings.map(([type, warnings]) => {
          const isExpanded = expandedTypes.has(type);
          const severity = warnings[0].severity;
          const label = WARNING_TYPE_LABELS[type] ?? '기타';

          return (
            <div key={type}>
              {/* Warning type header */}
              <button
                type="button"
                className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-gray-50 transition-colors text-left"
                onClick={() => toggleType(type)}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      severity === 'critical'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-yellow-100 text-yellow-700'
                    }`}
                  >
                    {severity === 'critical' ? '치명' : '경고'}
                  </span>
                  <span className="text-sm text-gray-700">{label}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                    {warnings.length}
                  </span>
                  <span className="text-xs text-gray-400">{isExpanded ? '▲' : '▼'}</span>
                </div>
              </button>

              {/* Expanded details */}
              {isExpanded && type !== 'assignee_schedule_overlap' && (
                <div className="px-4 pb-3">
                  <div className="space-y-1.5 pl-4 border-l-2 border-gray-200">
                    {warnings.map((w, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs text-gray-600">
                        <span className="shrink-0 mt-0.5 w-1.5 h-1.5 rounded-full bg-gray-300" />
                        <div className="flex-1">
                          <span>{w.message}</span>
                          {w.jiraKey && (
                            <span className="ml-2 inline-flex items-center rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-mono text-gray-500">
                              {w.jiraKey}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {type === 'assignee_schedule_overlap' && isExpanded && (() => {
                // Parse all overlap warnings
                const allOverlaps = warnings.map(w => parseOverlapData(w.message)).filter((d): d is OverlapData => d !== null);
                
                // Apply radio filter
                const filtered = allOverlaps.filter(d => {
                  if (overlapFilter === 'all') return true;
                  if (overlapFilter === 'overlap') return d.overlapType === 'overlap';
                  if (overlapFilter === 'exact') return d.overlapType === 'exact';
                  return true;
                });

                // Group by role+assignee
                const grouped = new Map<string, { role: string; assignee: string; items: OverlapData[] }>();
                for (const d of filtered) {
                  const key = `${d.role}|${d.assignee}`;
                  if (!grouped.has(key)) {
                    grouped.set(key, { role: d.role, assignee: d.assignee, items: [] });
                  }
                  grouped.get(key)!.items.push(d);
                }

                return (
                  <div className="px-4 pb-3 space-y-3">
                    {/* Radio buttons */}
                    <div className="flex items-center gap-4 text-xs">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input type="radio" name="overlapFilter" value="all" checked={overlapFilter === 'all'} onChange={() => setOverlapFilter('all')} className="w-3 h-3" />
                        <span>전체</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input type="radio" name="overlapFilter" value="overlap" checked={overlapFilter === 'overlap'} onChange={() => setOverlapFilter('overlap')} className="w-3 h-3" />
                        <span>일정 겹침만</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input type="radio" name="overlapFilter" value="exact" checked={overlapFilter === 'exact'} onChange={() => setOverlapFilter('exact')} className="w-3 h-3" />
                        <span>일정 중복만</span>
                      </label>
                    </div>

                    {/* Grouped by assignee */}
                    {Array.from(grouped.values()).map(({ role, assignee, items }) => (
                      <div key={`${role}|${assignee}`} className="border-l-2 border-gray-200 pl-3">
                        <p className="text-xs font-medium text-gray-700 mb-1">
                          [{role}] {assignee} ({items.length}건)
                        </p>
                        <div className="space-y-1">
                          {items.map((item, idx) => (
                            <div key={idx} className="text-xs text-gray-600">
                              <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium mr-1 ${item.overlapType === 'exact' ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'}`}>
                                {item.overlapType === 'exact' ? '일정 중복' : '일정 겹침'}
                              </span>
                              <span className="font-medium">{item.otherTaskId}</span>
                              <span className="text-gray-400">({item.otherJiraKey})</span>
                              <span className="ml-1">"{item.otherSummary}"</span>
                              {item.overlapType === 'overlap' && (
                                <span className="ml-1 text-gray-500">({item.otherStart}~{item.otherEnd})</span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}

                    {filtered.length === 0 && (
                      <p className="text-xs text-gray-400">해당 유형의 일정 중복 없음</p>
                    )}
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ===== Jira Ticket 상세 목록 (Task 2.6) =====

function TicketDetailTable({ tickets }: { tickets: SbfTicket[] }) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState('');

  const columns = useMemo<ColumnDef<SbfTicket, unknown>[]>(() => [
    { accessorKey: 'jiraKey', header: 'Jira Key', size: 100 },
    {
      accessorKey: 'summary',
      header: '요약',
      size: 350,
      cell: ({ getValue }) => {
        const text = getValue() as string;
        return <span className="whitespace-normal break-all text-xs">{text}</span>;
      },
    },
    {
      accessorKey: 'taskType',
      header: '업무대분류',
      size: 80,
      cell: ({ getValue }) => getValue() ?? '-',
    },
    {
      id: 'milestone',
      header: 'Milestone',
      size: 120,
      accessorFn: (row) => row.milestone.standardName,
    },
    { accessorKey: 'originalStatus', header: '원본상태', size: 80 },
    {
      accessorKey: 'sbfAnalysisStatus',
      header: '분석상태',
      size: 100,
      cell: ({ getValue }) => {
        const status = getValue() as SbfAnalysisStatus;
        return (
          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusColor(status)}`}>
            {status}
          </span>
        );
      },
    },
    {
      accessorKey: 'planStartDate',
      header: '계획시작일',
      size: 100,
      cell: ({ getValue }) => (getValue() as string | null) ?? '-',
    },
    {
      accessorKey: 'planEndDate',
      header: '계획종료일',
      size: 100,
      cell: ({ getValue }) => (getValue() as string | null) ?? '-',
    },
    {
      accessorKey: 'inspectionDate',
      header: 'SKT/B점검일',
      size: 100,
      cell: ({ getValue }) => (getValue() as string | null) ?? '-',
    },
    {
      accessorKey: 'wbsAssignee',
      header: 'WBS담당자',
      size: 90,
      cell: ({ getValue }) => {
        const val = getValue() as string;
        if (val === '미지정') return <span className="italic text-orange-500">미지정</span>;
        return val;
      },
    },
    {
      accessorKey: 'sktbAssignee',
      header: 'SKT/B담당자',
      size: 90,
      cell: ({ getValue }) => {
        const val = getValue() as string;
        if (val === '미지정') return <span className="italic text-orange-500">미지정</span>;
        return val;
      },
    },
    { accessorKey: 'track', header: 'Track', size: 80 },
  ], []);

  const table = useReactTable({
    data: tickets,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  return (
    <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
      {/* Header + Search */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <h3 className="text-sm font-semibold text-gray-700">Jira Ticket 상세 ({tickets.length}건)</h3>
        <input
          type="text"
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          placeholder="Jira Key, 요약 검색..."
          className="w-full max-w-xs rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="bg-gray-50 border-b border-gray-200">
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    className="px-3 py-2 text-left font-medium text-gray-600 whitespace-nowrap cursor-pointer select-none hover:bg-gray-100"
                    onClick={header.column.getToggleSortingHandler()}
                    style={{ width: header.getSize() }}
                  >
                    <div className="flex items-center gap-1">
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                      {header.column.getIsSorted() === 'asc' && ' ▲'}
                      {header.column.getIsSorted() === 'desc' && ' ▼'}
                    </div>
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 hover:bg-gray-50">
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="px-3 py-2 whitespace-nowrap">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}








