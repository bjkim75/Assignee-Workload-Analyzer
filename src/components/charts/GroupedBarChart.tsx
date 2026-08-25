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

export interface GroupedBarChartDataItem {
  /** X축 라벨 (예: 담당자명, 월) */
  label: string;
  /** 각 그룹 항목의 값 (키: 그룹명, 값: 건수) */
  [group: string]: string | number;
}

interface GroupedBarChartProps {
  /** 차트 데이터 */
  data: GroupedBarChartDataItem[];
  /** 그룹별 카테고리 키 목록 */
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
  /** X축 라벨 각도 (기본 0도, 담당자명이 많을 때 -45 사용) */
  xAxisAngle?: number;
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
 * 월별 Grouped Bar 차트 컴포넌트.
 * 담당자별 또는 카테고리별로 바를 그룹핑하여 비교 표시한다.
 * WBS 담당자 분석과 SKT/B 담당자 분석 뷰에서 공통 사용 가능.
 */
export default function GroupedBarChart({
  data,
  categories,
  colors,
  xAxisLabel,
  yAxisLabel,
  title,
  height = 400,
  xAxisAngle = 0,
}: GroupedBarChartProps) {
  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 p-8">
        <p className="text-sm text-gray-500">표시할 데이터가 없습니다.</p>
      </div>
    );
  }

  const bottomMargin = xAxisAngle !== 0 ? 60 : 20;

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      {title && (
        <h3 className="mb-4 text-sm font-semibold text-gray-700">{title}</h3>
      )}
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          data={data}
          margin={{ top: 10, right: 30, left: 20, bottom: bottomMargin }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 14, fill: '#6B7280' }}
            angle={xAxisAngle}
            textAnchor={xAxisAngle !== 0 ? 'end' : 'middle'}
            interval={0}
            label={
              xAxisLabel
                ? { value: xAxisLabel, position: 'insideBottom', offset: xAxisAngle !== 0 ? -50 : -10, fontSize: 14 }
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
              fill={colors[category] || DEFAULT_COLORS[index % DEFAULT_COLORS.length]}
              name={category}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

