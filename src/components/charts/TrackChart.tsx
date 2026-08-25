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

export interface TrackMonthlyDataItem {
  /** 월 라벨 (예: "2026-01") */
  month: string;
  /** Track별 건수 (키: Track명, 값: 건수) */
  [track: string]: string | number;
}

interface TrackChartProps {
  /** 월별 Track 배분 추이 데이터 */
  data: TrackMonthlyDataItem[];
  /** Track 목록 (범례 순서) */
  tracks: string[];
  /** Track별 색상 매핑 */
  colors: Record<string, string>;
  /** 차트 제목 */
  title?: string;
  /** 차트 높이 (px) */
  height?: number;
  /** 스택 여부 */
  stacked?: boolean;
}

const TRACK_COLORS: string[] = [
  '#3B82F6', // blue-500
  '#10B981', // emerald-500
  '#F59E0B', // amber-500
  '#EF4444', // red-500
  '#8B5CF6', // violet-500
  '#EC4899', // pink-500
  '#06B6D4', // cyan-500
  '#84CC16', // lime-500
  '#F97316', // orange-500
  '#14B8A6', // teal-500
  '#A855F7', // purple-500
  '#64748B', // slate-500
];

/**
 * Track별 월별 배분 추이 차트 컴포넌트.
 * Track 분석 뷰에서 Track별 월별 배분 현황을 Stacked/Grouped Bar로 표시한다.
 */
export default function TrackChart({
  data,
  tracks,
  colors,
  title,
  height = 400,
  stacked = true,
}: TrackChartProps) {
  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 p-8">
        <p className="text-sm text-gray-500">표시할 데이터가 없습니다.</p>
      </div>
    );
  }

  // 월 라벨을 YYYY년 MM월 형식으로 변환
  const formatMonth = (month: string): string => {
    const [year, m] = month.split('-');
    return `${year}년 ${m}월`;
  };

  const formattedData = data.map((item) => ({
    ...item,
    label: formatMonth(item.month),
  }));

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 relative overflow-visible" style={{ zIndex: 10 }}>
      {title && (
        <h3 className="mb-4 text-sm font-semibold text-gray-700">{title}</h3>
      )}
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          data={formattedData}
          margin={{ top: 10, right: 30, left: 20, bottom: 20 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 14, fill: '#6B7280' }}
            angle={-30}
            textAnchor="end"
            height={60}
          />
          <YAxis
            tick={{ fontSize: 14, fill: '#6B7280' }}
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={{ fontSize: 14, borderRadius: 8 }}
            labelStyle={{ fontWeight: 600 }}
            wrapperStyle={{ zIndex: 100 }}
          />
          <Legend wrapperStyle={{ fontSize: 14, paddingTop: 8 }} />
          {tracks.map((track, index) => (
            <Bar
              key={track}
              dataKey={track}
              stackId={stacked ? 'stack' : undefined}
              fill={colors[track] || TRACK_COLORS[index % TRACK_COLORS.length]}
              name={track}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}



