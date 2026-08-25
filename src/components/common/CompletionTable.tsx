import type { CompletionByMonth } from '../../core/aggregator';

interface CompletionTableProps {
  data: CompletionByMonth;
  title?: string;
}

/**
 * SKT/B점검일 기준 월별 최종완료 건수 테이블.
 * 담당자×월 크로스탭 형태로 완료 건수를 표시한다.
 */
export function CompletionTable({ data, title = 'SKT/B점검일 기준 월별 최종완료' }: CompletionTableProps) {
  const { rows, months, grandTotal } = data;

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-4">
        <h4 className="text-sm font-medium text-gray-700">{title}</h4>
        <p className="mt-2 text-sm text-gray-500">완료 데이터가 없습니다.</p>
      </div>
    );
  }

  // 월 합계 행 계산
  const monthTotals: Record<string, number> = {};
  for (const month of months) {
    monthTotals[month] = rows.reduce((sum, row) => sum + (row.monthlyData[month] || 0), 0);
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-sm font-medium text-gray-700">{title}</h4>
        <span className="text-xs text-gray-500">총 {grandTotal}건 완료</span>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-green-50">
              <th className="px-3 py-2 text-left font-medium text-gray-700">
                SKT/B 담당자
              </th>
              {months.map((month) => (
                <th
                  key={month}
                  className="px-3 py-2 text-center font-medium text-gray-700"
                >
                  {formatMonth(month)}
                </th>
              ))}
              <th className="px-3 py-2 text-center font-semibold text-gray-900">합계</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const isUnassigned = row.assignee === '미지정';
              return (
                <tr
                  key={row.assignee}
                  className={`border-b border-gray-100 ${isUnassigned ? 'bg-amber-50' : 'hover:bg-gray-50'}`}
                >
                  <td className="px-3 py-2 font-medium text-gray-900">
                    {row.assignee}
                    {isUnassigned && (
                      <span className="ml-1 text-xs text-amber-600">(미지정)</span>
                    )}
                  </td>
                  {months.map((month) => (
                    <td key={month} className="px-3 py-2 text-center text-gray-700">
                      {row.monthlyData[month] || 0}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-center font-semibold text-gray-900">
                    {row.total}
                  </td>
                </tr>
              );
            })}
            {/* 합계 행 */}
            <tr className="border-t-2 border-gray-300 bg-green-50 font-semibold">
              <td className="px-3 py-2 text-gray-900">합계</td>
              {months.map((month) => (
                <td key={month} className="px-3 py-2 text-center text-gray-900">
                  {monthTotals[month] || 0}
                </td>
              ))}
              <td className="px-3 py-2 text-center text-gray-900">{grandTotal}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** YYYY-MM → YYYY년 MM월 형식 변환 */
function formatMonth(month: string): string {
  const [year, m] = month.split('-');
  return `${year}년 ${m}월`;
}
