import type { CrosstabData } from '../../core/aggregator';

interface CrosstabTableProps {
  data: CrosstabData;
  title: string;
  /** 담당자 클릭 시 drill-down 콜백 */
  onAssigneeClick?: (assignee: string) => void;
  /** 강조 표시할 담당자 */
  highlightedAssignee?: string | null;
}

/**
 * 담당자×월 크로스탭 테이블 컴포넌트.
 * 행: 담당자, 열: 월(YYYY-MM), 셀: 건수, 행 합계 포함.
 */
export function CrosstabTable({
  data,
  title,
  onAssigneeClick,
  highlightedAssignee,
}: CrosstabTableProps) {
  if (data.rows.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-4">
        <h4 className="text-sm font-medium text-gray-600">{title}</h4>
        <p className="mt-2 text-sm text-gray-400">데이터가 없습니다.</p>
      </div>
    );
  }

  // 월 헤더를 YYYY년 MM월 형식으로 포맷
  const formatMonth = (month: string): string => {
    const [year, m] = month.split('-');
    return `${year}년 ${m}월`;
  };

  // 월별 합계 계산
  const monthTotals: Record<string, number> = {};
  for (const month of data.months) {
    monthTotals[month] = data.rows.reduce(
      (sum, row) => sum + (row.monthlyData[month] || 0),
      0
    );
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100">
        <h4 className="text-sm font-medium text-gray-700">{title}</h4>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="sticky left-0 bg-gray-50 px-4 py-2 text-left font-medium text-gray-600 whitespace-nowrap z-10">
                담당자
              </th>
              {data.months.map((month) => (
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
            {data.rows.map((row) => {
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
                        title={`${row.assignee}의 상세 Ticket 목록 보기`}
                      >
                        {row.assignee}
                        {isUnassigned && (
                          <span className="ml-1 text-xs text-amber-600">(미지정)</span>
                        )}
                      </button>
                    ) : (
                      <span className={isUnassigned ? 'text-amber-700 font-medium' : 'text-gray-900'}>
                        {row.assignee}
                      </span>
                    )}
                  </td>
                  {data.months.map((month) => {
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
              {data.months.map((month) => (
                <td key={month} className="px-3 py-2 text-center text-gray-800 tabular-nums">
                  {monthTotals[month] || 0}
                </td>
              ))}
              <td className="px-3 py-2 text-center text-gray-900 bg-gray-200 tabular-nums">
                {data.grandTotal}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
