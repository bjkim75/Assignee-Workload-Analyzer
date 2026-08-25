import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

export interface StackedBarChartDataItem {
  /** X축 라벨 (예: "2026년 01월", "2026년 02월") */
  label: string;
  /** 각 스택 항목의 값 (키: 카테고리명, 값: 건수) */
  [category: string]: string | number;
}

interface StackedBarChartProps {
  /** 차트 데이터 */
  data: StackedBarChartDataItem[];
  /** 스택별 카테고리 키 목록 (data의 키명과 일치) */
  categories: string[];
  /** 카테고리별 색상 매핑 */
  colors: Record<string, string>;
  /** X축 라벨 */
  xAxisLabel?: string;
  /** Y축 라벨 */
  yAxisLabel?: string;
  /** 차트 제목 */
  title?: string;
  /** 차트 높이 (px) */
  height?: number;
}

const DEFAULT_COLORS: string[] = [
  '#3B82F6', // blue-500
  '#10B981', // emerald-500
  '#F59E0B', // amber-500
  '#EF4444', // red-500
  '#8B5CF6', // violet-500
  '#EC4899', // pink-500
  '#06B6D4', // cyan-500
  '#84CC16', // lime-500
];

/**
 * 월별 Stacked Bar 차트 컴포넌트.
 * 상위기획/상세설계(또는 세부분류)를 월별로 적층 표시한다.
 * WBS 담당자 분석과 SKT/B 담당자 분석 뷰에서 공통 사용 가능.
 */
export default function StackedBarChart({
  data,
  categories,
  colors,
  xAxisLabel,
  yAxisLabel,
  title,
  height = 400,
}: StackedBarChartProps) {
  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 p-8">
        <p className="text-sm text-gray-500">표시할 데이터가 없습니다.</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      {title && (
        <h3 className="mb-4 text-sm font-semibold text-gray-700">{title}</h3>
      )}
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          data={data}
          margin={{ top: 10, right: 30, left: 20, bottom: 20 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 14, fill: '#6B7280' }}
            label={
              xAxisLabel
                ? { value: xAxisLabel, position: 'insideBottom', offset: -10, fontSize: 14 }
                : undefined
            }
          />
          <YAxis
            tick={{ fontSize: 14, fill: '#6B7280' }}
            allowDecimals={false}
            label={
              yAxisLabel
                ? { value: yAxisLabel, angle: -90, position: 'insideLeft', fontSize: 14 }
                : undefined
            }
          />
          <Tooltip
            contentStyle={{ fontSize: 14, borderRadius: 8 }}
            labelStyle={{ fontWeight: 600 }}
          />
          <Legend wrapperStyle={{ fontSize: 14 }} />
          {categories.map((category, index) => (
            <Bar
              key={category}
              dataKey={category}
              stackId="stack"
              fill={colors[category] || DEFAULT_COLORS[index % DEFAULT_COLORS.length]}
              name={category}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

