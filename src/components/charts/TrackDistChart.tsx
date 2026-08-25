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
  PieChart,
  Pie,
} from 'recharts';
import { useState } from 'react';

export interface TrackDistDataItem {
  /** Track 이름 */
  name: string;
  /** 건수 */
  count: number;
  /** 비율 (0~100) */
  percentage: number;
}

interface TrackDistChartProps {
  /** Track 분포 데이터 */
  data: TrackDistDataItem[];
  /** 차트 제목 */
  title?: string;
  /** 차트 높이 (px) */
  height?: number;
  /** 초기 표시 모드 ('bar' | 'pie') */
  defaultMode?: 'bar' | 'pie';
  /** Bar 클릭 이벤트 */
  onBarClick?: (name: string) => void;
  /** 선택된 항목 */
  selectedItem?: string | null;
}

const CHART_COLORS: string[] = [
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
 * Track 분포 차트 컴포넌트.
 * Track별 건수를 Bar 차트 또는 Pie 차트로 표시한다.
 * 토글 버튼으로 Bar/Pie 모드를 전환할 수 있다.
 */
export default function TrackDistChart({
  data,
  title,
  height = 400,
  defaultMode = 'bar',
  onBarClick,
  selectedItem,
}: TrackDistChartProps) {
  const [mode, setMode] = useState<'bar' | 'pie'>(defaultMode);

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 p-8">
        <p className="text-sm text-gray-500">표시할 데이터가 없습니다.</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="mb-4 flex items-center justify-between">
        {title && (
          <h3 className="text-sm font-semibold text-gray-700">{title}</h3>
        )}
        <div className="flex gap-1 rounded-md border border-gray-200 p-0.5">
          <button
            type="button"
            onClick={() => setMode('bar')}
            className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
              mode === 'bar'
                ? 'bg-blue-500 text-white'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            Bar
          </button>
          <button
            type="button"
            onClick={() => setMode('pie')}
            className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
              mode === 'pie'
                ? 'bg-blue-500 text-white'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            Pie
          </button>
        </div>
      </div>

      {mode === 'bar' ? (
        <ResponsiveContainer width="100%" height={height}>
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 10, right: 30, left: 80, bottom: 10 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
            <XAxis
              type="number"
              tick={{ fontSize: 14, fill: '#6B7280' }}
              allowDecimals={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ fontSize: 14, fill: '#6B7280' }}
              width={70}
            />
            <Tooltip
              contentStyle={{ fontSize: 14, borderRadius: 8 }}
              formatter={(value: number, _name: string, props) => {
                const item = props?.payload as TrackDistDataItem | undefined;
                const pct = item?.percentage?.toFixed(1) ?? '0.0';
                return [`${value}건 (${pct}%)`, 'Track'];
              }}
            />
            <Bar dataKey="count" name="건수" radius={[0, 4, 4, 0]} cursor={onBarClick ? "pointer" : undefined} onClick={onBarClick ? (d: any) => onBarClick(d?.name) : undefined}>
              {data.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={selectedItem === entry.name ? '#2563EB' : CHART_COLORS[index % CHART_COLORS.length]}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          <PieChart>
            <Pie
              data={data}
              dataKey="count"
              nameKey="name"
              cx="50%"
              cy="50%"
              outerRadius={Math.min(height * 0.35, 150)}
              label={({ name, percentage }: { name: string; percentage: number }) =>
                `${name} (${percentage.toFixed(1)}%)`
              }
              labelLine={{ stroke: '#9CA3AF', strokeWidth: 1 }}
            >
              {data.map((_entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={CHART_COLORS[index % CHART_COLORS.length]}
                />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{ fontSize: 14, borderRadius: 8 }}
              formatter={(value: number, _name: string, props) => {
                const item = props?.payload as TrackDistDataItem | undefined;
                const pct = item?.percentage?.toFixed(1) ?? '0.0';
                return [`${value}건 (${pct}%)`, item?.name ?? ''];
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: 14 }}
              formatter={(value: string) => <span className="text-gray-700">{value}</span>}
            />
          </PieChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}




