import { useMemo, useState, useCallback, useRef } from 'react';
import { useFilterContext } from '../../context/FilterContext';
import { useAnalysisContext } from '../../context/AnalysisContext';
import {
  computeCrosstab,
  computeDetailSubTypeSummary,
} from '../../core/aggregator';
import type { CrosstabData } from '../../core/aggregator';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from 'recharts';

export default function SKTBAssigneeView() {
  const { analysisResult } = useAnalysisContext();
  const { filteredTickets, filteredAllocations, filters } = useFilterContext();
  const [selectedAssignee, setSelectedAssignee] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const completionRef = useRef<HTMLDivElement>(null);

  // 크로스탭: 상위기획 배분
  const upperPlanCrosstab = useMemo<CrosstabData>(
    () => computeCrosstab(filteredAllocations, 'sktb', '상위기획'),
    [filteredAllocations]
  );

  // 크로스탭: 상세설계 배분
  const detailDesignCrosstab = useMemo<CrosstabData>(
    () => computeCrosstab(filteredAllocations, 'sktb', '상세설계'),
    [filteredAllocations]
  );

  // 크로스탭: 전체 배분
  const totalCrosstab = useMemo<CrosstabData>(
    () => computeCrosstab(filteredAllocations, 'sktb'),
    [filteredAllocations]
  );

  // 상세설계 세부분류별 건수
  const detailSubTypeSummary = useMemo(
    () => computeDetailSubTypeSummary(filteredTickets, 'sktbAssignee'),
    [filteredTickets]
  );

  // "미지정" 건수
  const unassignedCount = useMemo(
    () => filteredTickets.filter((t) => t.sktbAssignee === '미지정').length,
    [filteredTickets]
  );

  // SKT/B 담당자별 티켓 수 Top 10
  const top10Ranking = useMemo(() => {
    const countMap = new Map<string, number>();
    for (const ticket of filteredTickets) {
      if (ticket.sktbAssignee === '미지정') continue;
      countMap.set(ticket.sktbAssignee, (countMap.get(ticket.sktbAssignee) || 0) + 1);
    }
    return Array.from(countMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [filteredTickets]);

  // 상세설계 필터 단독 선택 여부 (stacked bar 표시 조건)
  const showDetailBreakdown = useMemo(
    () => filters.taskTypes.length === 1 && filters.taskTypes[0] === '상세설계',
    [filters.taskTypes]
  );

  // 선택된 담당자의 월별 배분 분포
  const selectedAssigneeMonthlyDist = useMemo(() => {
    if (!selectedAssignee) return [];
    const assigneeTickets = filteredTickets.filter(
      (t) => t.sktbAssignee === selectedAssignee
    );
    const monthMap = new Map<
      string,
      { total: number; workflow: number; sbWork: number; other: number }
    >();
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

  // 필터 조건별 섹션 표시 판정
  const isDefault = filters.taskTypes.length === 0 || filters.taskTypes.length === 2;
  const showUpperPlan = isDefault || filters.taskTypes.includes('상위기획');
  const showDetailDesign = isDefault || filters.taskTypes.includes('상세설계');
  const showDetailSubType = isDefault || filters.taskTypes.includes('상세설계');
  const showTotal = isDefault;
  // SKT/B점검일 기준 완료 크로스탭 계산
  // 업무대분류 필터만 적용, 상태 필터 무시, inspectionDate 존재하는 모든 ticket 대상
  const completionCrosstab = useMemo<CrosstabData>(() => {
    const allTickets = analysisResult?.tickets ?? [];
    const targetTickets = allTickets.filter(t => {
      if (filters.taskTypes.length > 0 && t.taskType && !filters.taskTypes.includes(t.taskType)) return false;
      if (!t.inspectionDate) return false;
      return true;
    });
    const monthSet = new Set<string>();
    const assigneeMap = new Map<string, Record<string, number>>();

    for (const ticket of targetTickets) {
      const month = ticket.inspectionDate!.substring(0, 7);
      const assignee = ticket.sktbAssignee;
      monthSet.add(month);
      if (!assigneeMap.has(assignee)) assigneeMap.set(assignee, {});
      const monthData = assigneeMap.get(assignee)!;
      monthData[month] = (monthData[month] || 0) + 1;
    }

    const months = Array.from(monthSet).sort();
    const rows = Array.from(assigneeMap.entries())
      .map(([assignee, monthlyData]) => ({
        assignee,
        monthlyData,
        total: Object.values(monthlyData).reduce((s, v) => s + v, 0),
      }))
      .sort((a, b) => {
        if (a.assignee === '미지정') return 1;
        if (b.assignee === '미지정') return -1;
        return a.assignee.localeCompare(b.assignee, 'ko');
      });

    const grandTotal = rows.reduce((s, r) => s + r.total, 0);
    return { rows, months, grandTotal };
  }, [analysisResult, filters.taskTypes]);

  // 완료 현황 Top 10 Ranking (점검일 존재 ticket 기준)
  const completionTop10 = useMemo(() => {
    return completionCrosstab.rows
      .filter(r => r.assignee !== '미지정')
      .map(r => ({ name: r.assignee, count: r.total }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [completionCrosstab]);

  // 완료 섹션 선택 담당자 (배분과 별도 상태)
  const [selectedCompletionAssignee, setSelectedCompletionAssignee] = useState<string | null>(null);

  // 완료 섹션 선택 담당자의 월별 상태별 분포
  const selectedCompletionAssigneeDist = useMemo(() => {
    if (!selectedCompletionAssignee) return [];
    const allTickets = analysisResult?.tickets ?? [];
    const tickets = allTickets.filter(t => {
      if (t.sktbAssignee !== selectedCompletionAssignee) return false;
      if (filters.taskTypes.length > 0 && t.taskType && !filters.taskTypes.includes(t.taskType)) return false;
      if (!t.inspectionDate) return false;
      return true;
    });
    const monthMap = new Map<string, { total: number; final: number; inspected: number; excluded: number; inProgress: number; waiting: number }>();
    for (const ticket of tickets) {
      const month = ticket.inspectionDate!.substring(0, 7);
      if (!monthMap.has(month)) {
        monthMap.set(month, { total: 0, final: 0, inspected: 0, excluded: 0, inProgress: 0, waiting: 0 });
      }
      const entry = monthMap.get(month)!;
      entry.total++;
      if (ticket.originalStatus === '최종완료') entry.final++;
      else if (ticket.originalStatus === '검수완료') entry.inspected++;
      else if (ticket.originalStatus === '제외') entry.excluded++;
      else if (ticket.originalStatus === '진행중') entry.inProgress++;
      else if (ticket.originalStatus === '대기') entry.waiting++;
    }
    return Array.from(monthMap.entries())
      .map(([month, data]) => ({ month, ...data }))
      .sort((a, b) => a.month.localeCompare(b.month));
  }, [analysisResult, filters.taskTypes, selectedCompletionAssignee]);

  if (!analysisResult) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900">SKT/B 담당자 분석</h2>
        <p className="mt-2 text-sm text-gray-500">
          파일을 업로드하면 분석 결과가 표시됩니다.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 헤더 및 미지정 알림 */}
      {/* 헤더 및 미지정 알림 */}
      <div ref={topRef} className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-gray-900">SKT/B 담당자 분석</h2>
          {completionCrosstab.grandTotal > 0 && (
            <button type="button" onClick={() => completionRef.current?.scrollIntoView({ behavior: 'smooth' })} className="text-lg text-blue-600 hover:text-blue-800 hover:underline">
              SKT/B점검일 기준 완료 Ranking으로 이동 →
            </button>
          )}
        </div>
        {unassignedCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
            미지정: {unassignedCount}건
          </span>
        )}
      </div>
      {/* SKT/B 담당자 티켓 Ranking Top 10 */}
      {top10Ranking.length > 0 && (
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <h3 className="mb-4 text-sm font-semibold text-gray-700">
            SKT/B 담당자 티켓 Ranking (Top 10)
          </h3>
          <ResponsiveContainer width="100%" height={Math.max(400, top10Ranking.length * 50)}>
            <BarChart
              data={top10Ranking}
              layout="vertical"
              margin={{ top: 5, right: 30, left: 100, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fontSize: 14, fill: '#6B7280' }}
              />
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
              <Bar
                dataKey="count"
                radius={[0, 4, 4, 0]}
                cursor="pointer"
                onClick={(data: any) => {
                  const name = data?.name;
                  if (name)
                    setSelectedAssignee((prev: string | null) =>
                      prev === name ? null : name
                    );
                }}
              >
                {top10Ranking.map((_entry, index) => (
                  <Cell
                    key={index}
                    fill={
                      index === 0 ? '#2563EB' : index < 3 ? '#3B82F6' : '#93C5FD'
                    }
                  />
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
              <Tooltip contentStyle={{ fontSize: 14, borderRadius: 8 }} />
              {showDetailBreakdown && <Legend wrapperStyle={{ fontSize: 14 }} />}
              {showDetailBreakdown && (
                <Bar
                  dataKey="workflow"
                  stackId="stack"
                  name="업무 Flow"
                  fill="#3B82F6"
                />
              )}
              {showDetailBreakdown && (
                <Bar
                  dataKey="sbWork"
                  stackId="stack"
                  name="SB 작업"
                  fill="#10B981"
                />
              )}
              {showDetailBreakdown && (
                <Bar
                  dataKey="other"
                  stackId="stack"
                  name="기타 상세설계"
                  fill="#F59E0B"
                  radius={[4, 4, 0, 0]}
                />
              )}
              {!showDetailBreakdown && (
                <Bar
                  dataKey="total"
                  fill="#3B82F6"
                  name="배분 건수"
                  radius={[4, 4, 0, 0]}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Section 1: 상위기획 월별 배분 */}
      {showUpperPlan && (
        <CrosstabSection
          title="월별 상위기획 배분 건수"
          data={upperPlanCrosstab}
          onAssigneeClick={handleAssigneeClick}
          highlightedAssignee={selectedAssignee}
        />
      )}

      {/* Section 2: 상세설계 월별 배분 */}
      {showDetailDesign && (
        <CrosstabSection
          title="월별 상세설계 배분 건수"
          data={detailDesignCrosstab}
          onAssigneeClick={handleAssigneeClick}
          highlightedAssignee={selectedAssignee}
        />
      )}

      {/* Section 3: 상세설계 세부분류 건수 */}
      {showDetailSubType && <DetailSubTypeTable data={detailSubTypeSummary} />}

      {/* Section 4: 전체 월별 배분 (default only) */}
      {showTotal && (
        <CrosstabSection
          title="월별 전체 배분 건수"
          data={totalCrosstab}
          onAssigneeClick={handleAssigneeClick}
          highlightedAssignee={selectedAssignee}
        />
      )}

      {/* 완료 현황 Ranking Top 10 */}
      {completionTop10.length > 0 && (
        <div ref={completionRef} className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="flex items-center gap-3 mb-4">
            <h3 className="text-sm font-semibold text-gray-700">SKT/B점검일 기준 완료 Ranking (Top 10)</h3>
            <button type="button" onClick={() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="text-sm text-blue-600 hover:text-blue-800 hover:underline font-medium">← SKT/B 담당자 분석으로 이동</button>
          </div>
          <ResponsiveContainer width="100%" height={Math.max(400, completionTop10.length * 50)}>
            <BarChart data={completionTop10} layout="vertical" margin={{ top: 5, right: 30, left: 100, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 14, fill: '#6B7280' }} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 14, fill: '#374151' }} width={90} />
              <Tooltip contentStyle={{ fontSize: 14, borderRadius: 8 }} formatter={(value: number) => [`${value}
건`
, '완료 건수']} />
              <Bar dataKey="count" radius={[0, 4, 4, 0]} cursor="pointer" onClick={(data: any) => { const name = data?.name; if (name) setSelectedCompletionAssignee((prev: string | null) => prev === name ? null : name); }}>
                {completionTop10.map((_entry, index) => (
                  <Cell key={index} fill={index === 0 ? '#059669' : index < 3 ? '#10B981' : '#6EE7B7'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* 선택된 완료 담당자의 월별 상태별 분포 차트 */}
      {selectedCompletionAssignee && selectedCompletionAssigneeDist.length > 0 && (
        <div className="rounded-lg border border-green-200 bg-green-50/30 p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-green-800">
              {selectedCompletionAssignee} - 월별 완료 분포 (SKT/B점검일 기준)
            </h3>
            <button type="button" onClick={() => setSelectedCompletionAssignee(null)} className="text-xs text-green-600 hover:text-green-800">닫기</button>
          </div>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart
              data={selectedCompletionAssigneeDist}
              margin={{ top: 5, right: 30, left: 20, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="month" tick={{ fontSize: 14, fill: 
'#6B7280'
 }} angle={-30} textAnchor="end" height={50} />
              <YAxis allowDecimals={false} tick={{ fontSize: 14, fill: 
'#6B7280'
 }} />
              <Tooltip contentStyle={{ fontSize: 14, borderRadius: 8 }} />
              <Legend wrapperStyle={{ fontSize: 14 }} />
              <Bar dataKey="final" stackId="stack" name="최종완료" fill="#10B981" />
              <Bar dataKey="inspected" stackId="stack" name="검수완료" fill="#3B82F6" />
              <Bar dataKey="excluded" stackId="stack" name="제외" fill="#6B7280" />
              <Bar dataKey="inProgress" stackId="stack" name="진행중" fill="#F59E0B" />
              <Bar dataKey="waiting" stackId="stack" name="대기" fill="#EF4444" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Section 5: SKT/B점검일 기준 월별 완료 현황 */}
      {completionCrosstab.grandTotal > 0 && (
        <CrosstabSection
          title="SKT/B점검일 기준 월별 완료 현황"
          subtitle="[상태: 최종완료(초록), 검수완료(파랑), 제외(회색), 진행중(노랑), 대기(빨강)]"
          data={completionCrosstab}
          onAssigneeClick={(assignee) => setSelectedCompletionAssignee(prev => prev === assignee ? null : assignee)}
          highlightedAssignee={selectedCompletionAssignee}
        />
      )}

      {/* 크로스탭에서 선택한 담당자의 월별 완료 분포 */}
      {selectedCompletionAssignee && selectedCompletionAssigneeDist.length > 0 && (
        <div className="rounded-lg border border-green-200 bg-green-50/30 p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-green-800">
              {selectedCompletionAssignee} - 월별 완료 분포 (SKT/B점검일 기준)
            </h3>
            <button type="button" onClick={() => setSelectedCompletionAssignee(null)} className="text-xs text-green-600 hover:text-green-800">닫기</button>
          </div>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={selectedCompletionAssigneeDist} margin={{ top: 5, right: 30, left: 20, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="month" tick={{ fontSize: 14, fill: '#6B7280' }} angle={-30} textAnchor="end" height={50} />
              <YAxis allowDecimals={false} tick={{ fontSize: 14, fill: '#6B7280' }} />
              <Tooltip contentStyle={{ fontSize: 14, borderRadius: 8 }} />
              <Legend wrapperStyle={{ fontSize: 14 }} />
              <Bar dataKey="final" stackId="stack" name="최종완료" fill="#10B981" />
              <Bar dataKey="inspected" stackId="stack" name="검수완료" fill="#3B82F6" />
              <Bar dataKey="excluded" stackId="stack" name="제외" fill="#6B7280" />
              <Bar dataKey="inProgress" stackId="stack" name="진행중" fill="#F59E0B" />
              <Bar dataKey="waiting" stackId="stack" name="대기" fill="#EF4444" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

// ===== 내부 컴포넌트 =====

/** YYYY-MM → YYYY년 MM월 형식 변환 */
function formatMonth(month: string): string {
  const [year, m] = month.split('-');
  return `${year}년 ${m}월`;
}

/** 크로스탭 테이블 섹션 (담당자 클릭 지원) */
function CrosstabSection({
  title,
  subtitle,
  data,
  onAssigneeClick,
  highlightedAssignee,
}: {
  title: string;
  subtitle?: string;
  data: CrosstabData;
  onAssigneeClick?: (assignee: string) => void;
  highlightedAssignee?: string | null;
}) {
  const { rows, months, grandTotal } = data;

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-4">
        <h4 className="text-sm font-medium text-gray-700">{title}</h4>
        <p className="mt-2 text-sm text-gray-400">데이터가 없습니다.</p>
      </div>
    );
  }

  // 월별 합계
  const monthTotals: Record<string, number> = {};
  for (const month of months) {
    monthTotals[month] = rows.reduce(
      (sum, row) => sum + (row.monthlyData[month] || 0),
      0
    );
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
        <div className="flex items-center gap-2"><h4 className="text-sm font-medium text-gray-700">{title}</h4>{subtitle && <span className="text-xs text-gray-400">{subtitle}</span>}</div>
        <span className="text-xs text-gray-500">총 {grandTotal}건</span>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="sticky left-0 bg-gray-50 px-4 py-2 text-left font-medium text-gray-600 whitespace-nowrap z-10">
                SKT/B 담당자
              </th>
              {months.map((month) => (
                <th
                  key={month}
                  className="px-3 py-2 text-center font-medium text-gray-600 whitespace-nowrap"
                >
                  {formatMonth(month)}
                </th>
              ))}
              <th className="px-3 py-2 text-center font-semibold text-gray-700 whitespace-nowrap bg-gray-100">
                합계
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const isHighlighted = highlightedAssignee === row.assignee;
              const isUnassigned = row.assignee === '미지정';
              return (
                <tr
                  key={row.assignee}
                  className={`border-b border-gray-100 hover:bg-blue-50 transition-colors ${
                    isHighlighted ? 'bg-blue-50' : ''
                  } ${isUnassigned ? 'bg-amber-50/50' : ''}`}
                >
                  <td className="sticky left-0 bg-inherit px-4 py-2 whitespace-nowrap z-10">
                    {onAssigneeClick ? (
                      <button
                        type="button"
                        onClick={() => onAssigneeClick(row.assignee)}
                        className="text-blue-600 hover:text-blue-800 hover:underline font-medium"
                        title={`${row.assignee}의 상세 배분 분포 보기`}
                      >
                        {row.assignee}
                        {isUnassigned && (
                          <span className="ml-1 text-xs text-amber-600">
                            (미지정)
                          </span>
                        )}
                      </button>
                    ) : (
                      <span
                        className={
                          isUnassigned
                            ? 'text-amber-700 font-medium'
                            : 'text-gray-900 font-medium'
                        }
                      >
                        {row.assignee}
                      </span>
                    )}
                  </td>
                  {months.map((month) => {
                    const value = row.monthlyData[month] || 0;
                    return (
                      <td
                        key={month}
                        className={`px-3 py-2 text-center tabular-nums ${
                          value > 0 ? 'text-gray-900' : 'text-gray-300'
                        }`}
                      >
                        {value > 0 ? value : '-'}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-center font-semibold text-gray-900 bg-gray-50 tabular-nums">
                    {row.total}
                  </td>
                </tr>
              );
            })}
            {/* 합계 행 */}
            <tr className="bg-gray-100 font-semibold border-t border-gray-300">
              <td className="sticky left-0 bg-gray-100 px-4 py-2 text-gray-700 z-10">
                합계
              </td>
              {months.map((month) => (
                <td
                  key={month}
                  className="px-3 py-2 text-center text-gray-800 tabular-nums"
                >
                  {monthTotals[month] || 0}
                </td>
              ))}
              <td className="px-3 py-2 text-center text-gray-900 bg-gray-200 tabular-nums">
                {grandTotal}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** 상세설계 세부분류 테이블 */
function DetailSubTypeTable({
  data,
}: {
  data: {
    assignee: string;
    workflow: number;
    sbWork: number;
    otherDetail: number;
    total: number;
  }[];
}) {
  if (data.length === 0) {
    return null;
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100">
        <h4 className="text-sm font-medium text-gray-700">
          상세설계 세부분류별 건수 (SKT/B 담당자)
        </h4>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="px-4 py-2 text-left font-medium text-gray-600">
                담당자
              </th>
              <th className="px-3 py-2 text-center font-medium text-gray-600">
                업무 Flow
              </th>
              <th className="px-3 py-2 text-center font-medium text-gray-600">
                SB 작업
              </th>
              <th className="px-3 py-2 text-center font-medium text-gray-600">
                기타 상세설계
              </th>
              <th className="px-3 py-2 text-center font-semibold text-gray-700 bg-gray-100">
                합계
              </th>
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
                <td className="px-3 py-2 text-center tabular-nums">
                  {row.workflow}
                </td>
                <td className="px-3 py-2 text-center tabular-nums">
                  {row.sbWork}
                </td>
                <td className="px-3 py-2 text-center tabular-nums">
                  {row.otherDetail}
                </td>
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











