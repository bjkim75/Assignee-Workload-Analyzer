import { useMemo, useState, useCallback } from 'react';
import { useFilterContext } from '../../context/FilterContext';
import {
  computeCrosstab,
  computeDetailSubTypeSummary,
} from '../../core/aggregator';
import type { ParsedTicket } from '../../core/types';
import { CrosstabTable } from '../common/CrosstabTable';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts';

export default function WBSAssigneeView() {
  const { filteredTickets, filteredAllocations, filters } = useFilterContext();
  const [selectedAssignee, setSelectedAssignee] = useState<string | null>(null);

  // 상위기획 크로스탭
  const upperPlanCrosstab = useMemo(
    () => computeCrosstab(filteredAllocations, 'wbs', '상위기획'),
    [filteredAllocations]
  );

  // 상세설계 크로스탭
  const detailDesignCrosstab = useMemo(
    () => computeCrosstab(filteredAllocations, 'wbs', '상세설계'),
    [filteredAllocations]
  );

  // 전체 배분 크로스탭
  const totalCrosstab = useMemo(
    () => computeCrosstab(filteredAllocations, 'wbs'),
    [filteredAllocations]
  );

  // 상세설계 세부분류별 건수
  const detailSubTypeSummary = useMemo(
    () => computeDetailSubTypeSummary(filteredTickets, 'wbsAssignee'),
    [filteredTickets]
  );


  // 선택된 담당자의 상세 Ticket 목록
  const assigneeTickets = useMemo(() => {
    if (!selectedAssignee) return [];
    return filteredTickets.filter((t) => t.wbsAssignee === selectedAssignee);
  }, [filteredTickets, selectedAssignee]);

  // 미지정 건수 계산
  const unassignedCount = useMemo(
    () => filteredTickets.filter((t) => t.wbsAssignee === '미지정').length,
    [filteredTickets]
  );

  // WBS 담당자별 티켓 수 Top 10 (필터 적용 상태 반영)
  const top10Ranking = useMemo(() => {
    const countMap = new Map<string, number>();
    for (const ticket of filteredTickets) {
      if (ticket.wbsAssignee === '미지정') continue;
      countMap.set(ticket.wbsAssignee, (countMap.get(ticket.wbsAssignee) || 0) + 1);
    }
    return Array.from(countMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [filteredTickets]);

  const showDetailBreakdown = useMemo(
    () => filters.taskTypes.length === 1 && filters.taskTypes[0] === '상세설계',
    [filters.taskTypes]
  );

  // 선택된 담당자의 월별 배분 분포 (ticket의 계획시작일 기준, 세부분류 포함)
  const selectedAssigneeMonthlyDist = useMemo(() => {
    if (!selectedAssignee) return [];
    const assigneeTickets = filteredTickets.filter(t => t.wbsAssignee === selectedAssignee);
    const monthMap = new Map<string, { total: number; workflow: number; sbWork: number; other: number }>();
    for (const ticket of assigneeTickets) {
      if (!ticket.planStartDate) continue;
      const month = ticket.planStartDate.substring(0, 7);
      if (!monthMap.has(month)) {
        monthMap.set(month, { total: 0, workflow: 0, sbWork: 0, other: 0 });
      }
      const entry = monthMap.get(month)!;
      entry.total++;
      if (ticket.detailSubType === '업무 Flow') entry.workflow++;
      else if (ticket.detailSubType === 'SB 작업') entry.sbWork++;
      else if (ticket.detailSubType === '기타 상세설계') entry.other++;
    }
    return Array.from(monthMap.entries())
      .map(([month, data]) => ({ month, ...data }))
      .sort((a, b) => a.month.localeCompare(b.month));
  }, [filteredTickets, selectedAssignee]);

  const handleAssigneeClick = useCallback((assignee: string) => {
    setSelectedAssignee((prev) => (prev === assignee ? null : assignee));
  }, []);

  if (filteredTickets.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900">WBS 담당자 분석</h2>
        <p className="mt-2 text-sm text-gray-500">
          파일을 업로드하면 분석 결과가 표시됩니다.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900">WBS 담당자 분석</h2>
        {unassignedCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
            미지정: {unassignedCount}건
          </span>
        )}
      </div>

      {/* WBS 담당자 티켓 Ranking Top 10 */}
      {top10Ranking.length > 0 && (
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <h3 className="mb-4 text-sm font-semibold text-gray-700">
            WBS 담당자 티켓 Ranking (Top 10)
          </h3>
          <ResponsiveContainer width="100%" height={Math.max(400, top10Ranking.length * 50)}>
            <BarChart
              data={top10Ranking}
              layout="vertical"
              margin={{ top: 5, right: 30, left: 100, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 14, fill: '#6B7280' }} />
              <YAxis
                type="category"
                dataKey="name"
                tick={{ fontSize: 14, fill: '#374151' }}
                width={90}
              />
              <Tooltip
                contentStyle={{ fontSize: 14, borderRadius: 8 }}
                formatter={(value: number) => [`${value}건`, '티켓 수']}
              />
              <Bar dataKey="count" radius={[0, 4, 4, 0]} cursor="pointer" onClick={(data: any) => { const name = data?.name; if (name) setSelectedAssignee((prev: string | null) => prev === name ? null : name); }}>
                {top10Ranking.map((_entry, index) => (
                  <Cell key={index} fill={index === 0 ? '#2563EB' : index < 3 ? '#3B82F6' : '#93C5FD'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* 선택된 담당자의 월별 티켓 분포 */}
      {selectedAssignee && selectedAssigneeMonthlyDist.length > 0 && (
        <div className="rounded-lg border border-blue-200 bg-blue-50/30 p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-blue-800">
              {selectedAssignee} - 월별 티켓 배분 분포
            </h3>
            <button
              type="button"
              onClick={() => setSelectedAssignee(null)}
              className="text-xs text-blue-600 hover:text-blue-800"
            >
              닫기
            </button>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart
              data={selectedAssigneeMonthlyDist}
              margin={{ top: 5, right: 30, left: 20, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 14, fill: '#6B7280' }}
                angle={-30}
                textAnchor="end"
                height={50}
              />
              <YAxis allowDecimals={false} tick={{ fontSize: 14, fill: '#6B7280' }} />
              <Tooltip
                contentStyle={{ fontSize: 14, borderRadius: 8 }}
              />
              {showDetailBreakdown && <Legend wrapperStyle={{ fontSize: 14 }} />}
              {showDetailBreakdown && <Bar dataKey="workflow" stackId="stack" name="업무 Flow" fill="#3B82F6" />}
              {showDetailBreakdown && <Bar dataKey="sbWork" stackId="stack" name="SB 작업" fill="#10B981" />}
              {showDetailBreakdown && <Bar dataKey="other" stackId="stack" name="기타 상세설계" fill="#F59E0B" radius={[4, 4, 0, 0]} />}
              {!showDetailBreakdown && <Bar dataKey="total" fill="#3B82F6" name="배분 건수" radius={[4, 4, 0, 0]} />}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* 상위기획 월별 배분 크로스탭 */}
      <CrosstabTable
        data={upperPlanCrosstab}
        title="상위기획 - WBS 담당자별 월별 배분"
        onAssigneeClick={handleAssigneeClick}
        highlightedAssignee={selectedAssignee}
      />

      {/* 상세설계 월별 배분 크로스탭 */}
      <CrosstabTable
        data={detailDesignCrosstab}
        title="상세설계 - WBS 담당자별 월별 배분"
        onAssigneeClick={handleAssigneeClick}
        highlightedAssignee={selectedAssignee}
      />

      {/* 전체 월별 배분 크로스탭 (업무 대분류 필터 미적용 시에만 표시) */}
      {filters.taskTypes.length === 0 && (
        <CrosstabTable
          data={totalCrosstab}
          title="전체 - WBS 담당자별 월별 배분"
          onAssigneeClick={handleAssigneeClick}
          highlightedAssignee={selectedAssignee}
        />
      )}

      {/* 상세설계 세부분류별 건수 */}
      <DetailSubTypeTable data={detailSubTypeSummary} />


      {/* 선택된 담당자의 상세 Ticket 목록 (drill-down) */}
      {selectedAssignee && (
        <TicketDrillDown
          assignee={selectedAssignee}
          tickets={assigneeTickets}
          onClose={() => setSelectedAssignee(null)}
        />
      )}
    </div>
  );
}

// ===== 상세설계 세부분류 테이블 =====

interface DetailSubTypeTableProps {
  data: { assignee: string; workflow: number; sbWork: number; otherDetail: number; total: number }[];
}

function DetailSubTypeTable({ data }: DetailSubTypeTableProps) {
  if (data.length === 0) {
    return null;
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100">
        <h4 className="text-sm font-medium text-gray-700">
          상세설계 세부분류별 건수 (WBS 담당자)
        </h4>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="px-4 py-2 text-left font-medium text-gray-600">담당자</th>
              <th className="px-3 py-2 text-center font-medium text-gray-600">업무 Flow</th>
              <th className="px-3 py-2 text-center font-medium text-gray-600">SB 작업</th>
              <th className="px-3 py-2 text-center font-medium text-gray-600">기타 상세설계</th>
              <th className="px-3 py-2 text-center font-semibold text-gray-700 bg-gray-100">합계</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr
                key={row.assignee}
                className={`border-b border-gray-100 hover:bg-blue-50 ${
                  row.assignee === '미지정' ? 'bg-amber-50/50' : ''
                }`}
              >
                <td className="px-4 py-2 font-medium text-gray-900 whitespace-nowrap">
                  {row.assignee}
                  {row.assignee === '미지정' && (
                    <span className="ml-1 text-xs text-amber-600">(미지정)</span>
                  )}
                </td>
                <td className="px-3 py-2 text-center tabular-nums">{row.workflow}</td>
                <td className="px-3 py-2 text-center tabular-nums">{row.sbWork}</td>
                <td className="px-3 py-2 text-center tabular-nums">{row.otherDetail}</td>
                <td className="px-3 py-2 text-center font-semibold bg-gray-50 tabular-nums">
                  {row.total}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
// ===== Ticket Drill-Down 패널 =====

interface TicketDrillDownProps {
  assignee: string;
  tickets: ParsedTicket[];
  onClose: () => void;
}

function TicketDrillDown({ assignee, tickets, onClose }: TicketDrillDownProps) {
  const [page, setPage] = useState(0);
  const pageSize = 20;
  const totalPages = Math.ceil(tickets.length / pageSize);
  const pagedTickets = tickets.slice(page * pageSize, (page + 1) * pageSize);

  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50/30 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-blue-100 bg-blue-50">
        <h4 className="text-sm font-medium text-blue-800">
          {assignee} - 상세 Ticket 목록 ({tickets.length}건)
        </h4>
        <button
          type="button"
          onClick={onClose}
          className="text-blue-600 hover:text-blue-800 text-sm font-medium"
        >
          닫기
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-white border-b border-gray-200">
              <th className="px-3 py-2 text-left font-medium text-gray-600">ID</th>
              <th className="px-3 py-2 text-left font-medium text-gray-600 max-w-[300px]">요약</th>
              <th className="px-3 py-2 text-center font-medium text-gray-600">업무 유형</th>
              <th className="px-3 py-2 text-center font-medium text-gray-600">세부분류</th>
              <th className="px-3 py-2 text-center font-medium text-gray-600">분석 상태</th>
              <th className="px-3 py-2 text-center font-medium text-gray-600">Track</th>
              <th className="px-3 py-2 text-center font-medium text-gray-600">계획시작일</th>
              <th className="px-3 py-2 text-center font-medium text-gray-600">계획종료일</th>
            </tr>
          </thead>
          <tbody>
            {pagedTickets.map((ticket) => (
              <tr key={ticket.id} className="border-b border-gray-100 hover:bg-white">
                <td className="px-3 py-2 text-gray-600 whitespace-nowrap text-xs font-mono">
                  {ticket.id}
                </td>
                <td className="px-3 py-2 text-gray-900 max-w-[300px] truncate" title={ticket.summary}>
                  {ticket.summary}
                </td>
                <td className="px-3 py-2 text-center whitespace-nowrap">
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                      ticket.taskType === '상위기획'
                        ? 'bg-purple-100 text-purple-700'
                        : 'bg-teal-100 text-teal-700'
                    }`}
                  >
                    {ticket.taskType ?? '-'}
                  </span>
                </td>
                <td className="px-3 py-2 text-center text-gray-600 text-xs whitespace-nowrap">
                  {ticket.detailSubType ?? '-'}
                </td>
                <td className="px-3 py-2 text-center whitespace-nowrap">
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                      ticket.isCompleted
                        ? 'bg-green-100 text-green-700'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {ticket.analysisStatus}
                  </span>
                </td>
                <td className="px-3 py-2 text-center text-gray-600 text-xs whitespace-nowrap">
                  {ticket.track}
                </td>
                <td className="px-3 py-2 text-center text-gray-600 text-xs whitespace-nowrap">
                  {ticket.planStartDate ?? '-'}
                </td>
                <td className="px-3 py-2 text-center text-gray-600 text-xs whitespace-nowrap">
                  {ticket.planEndDate ?? '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* 페이지네이션 */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-4 py-2 border-t border-blue-100 bg-blue-50/50">
          <span className="text-xs text-gray-500">
            {page * pageSize + 1}-{Math.min((page + 1) * pageSize, tickets.length)} / {tickets.length}건
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="px-2 py-1 text-xs rounded border border-gray-300 bg-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
            >
              이전
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1}
              className="px-2 py-1 text-xs rounded border border-gray-300 bg-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
            >
              다음
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
















