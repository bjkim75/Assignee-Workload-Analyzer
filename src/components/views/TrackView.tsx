import { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useFilterContext } from '../../context/FilterContext';
import { useAnalysisContext } from '../../context/AnalysisContext';
import { computeTrackDistribution } from '../../core/aggregator';
import type { ParsedTicket } from '../../core/types';
import TrackDistChart from '../charts/TrackDistChart';
import type { TrackDistDataItem } from '../charts/TrackDistChart';
import TrackChart from '../charts/TrackChart';
import type { TrackMonthlyDataItem } from '../charts/TrackChart';

const TRACK_COLORS: string[] = [
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#84CC16',
  '#F97316',
  '#14B8A6',
  '#A855F7',
  '#64748B',
];

/** 상태 breakdown을 포맷팅 (0건인 상태는 생략) */
function formatStatusBreakdown(tickets: ParsedTicket[]): string {
  const statusMap = new Map<string, number>();
  for (const t of tickets) {
    const status = t.analysisStatus;
    statusMap.set(status, (statusMap.get(status) || 0) + 1);
  }

  const order = ['최종완료', '대기', '진행중'];
  const parts: string[] = [];

  for (const s of order) {
    const count = statusMap.get(s);
    if (count && count > 0) {
      parts.push(`${s}(${count}건)`);
    }
  }

  // 기타 상태
  for (const [s, count] of statusMap) {
    if (!order.includes(s) && count > 0) {
      parts.push(`${s}(${count}건)`);
    }
  }

  parts.push(`총(${tickets.length}건)`);
  return parts.join(', ');
}

// ===== Sub-Component: TrackDetailSubTypeTable =====

interface TrackDetailSubTypeTableProps {
  trackData: { track: string; workflow: number; sbWork: number; otherDetail: number; total: number }[];
  onTrackClick: (track: string) => void;
  selectedTrack: string | null;
}

function TrackDetailSubTypeTable({ trackData, onTrackClick, selectedTrack }: TrackDetailSubTypeTableProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <h3 className="mb-4 text-sm font-semibold text-gray-700">Track별 상세설계 분포</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50">
              <th className="px-3 py-2 text-left font-medium text-gray-600">Track</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">업무 Flow</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">SB 작업</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">기타 상세설계</th>
              <th className="px-3 py-2 text-right font-medium text-gray-600">합계</th>
            </tr>
          </thead>
          <tbody>
            {trackData.map((row) => (
              <tr
                key={row.track}
                className={`border-b border-gray-100 ${
                  selectedTrack === row.track ? 'bg-blue-50' : 'hover:bg-gray-50'
                }`}
              >
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => onTrackClick(row.track)}
                    className="text-left text-blue-600 hover:text-blue-800 hover:underline"
                  >
                    {row.track}
                  </button>
                </td>
                <td className="px-3 py-2 text-right text-gray-700">{row.workflow}</td>
                <td className="px-3 py-2 text-right text-gray-700">{row.sbWork}</td>
                <td className="px-3 py-2 text-right text-gray-700">{row.otherDetail}</td>
                <td className="px-3 py-2 text-right font-medium text-gray-900">{row.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ===== Sub-Component: SelectedTrackAssigneeTable =====

interface SelectedTrackAssigneeTableProps {
  tickets: ParsedTicket[];
  selectedTrack: string;
  trackColor: string;
  onClose: () => void;
}

function SelectedTrackAssigneeTable({ tickets, selectedTrack, trackColor, onClose }: SelectedTrackAssigneeTableProps) {
  // 월별 Ticket 분포
  const monthlyData = useMemo(() => {
    const monthMap = new Map<string, number>();
    for (const t of tickets) {
      const month = t.planStartDate?.substring(0, 7);
      if (month) {
        monthMap.set(month, (monthMap.get(month) || 0) + 1);
      }
    }
    const sorted = Array.from(monthMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    return sorted.map(([month, count]) => ({ month, count }));
  }, [tickets]);

  // WBS 담당자 Top 10
  const wbsTop10 = useMemo(() => {
    const assigneeMap = new Map<string, ParsedTicket[]>();
    for (const t of tickets) {
      const name = t.wbsAssignee;
      if (!assigneeMap.has(name)) assigneeMap.set(name, []);
      assigneeMap.get(name)!.push(t);
    }
    return Array.from(assigneeMap.entries())
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 10)
      .map(([assignee, tix]) => ({ assignee, tickets: tix }));
  }, [tickets]);

  // SKT/B 담당자 Top 10
  const sktbTop10 = useMemo(() => {
    const assigneeMap = new Map<string, ParsedTicket[]>();
    for (const t of tickets) {
      const name = t.sktbAssignee;
      if (!assigneeMap.has(name)) assigneeMap.set(name, []);
      assigneeMap.get(name)!.push(t);
    }
    return Array.from(assigneeMap.entries())
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 10)
      .map(([assignee, tix]) => ({ assignee, tickets: tix }));
  }, [tickets]);

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-700">
          <span className="inline-block w-3 h-3 rounded-sm mr-2" style={{ backgroundColor: trackColor }} />
          {selectedTrack} 상세 분석
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="rounded px-2 py-1 text-xs text-gray-500 hover:bg-gray-100 hover:text-gray-700"
        >
          닫기
        </button>
      </div>

      {/* 월별 Ticket 분포 Bar Chart */}
      {monthlyData.length > 0 && (
        <div className="mb-6">
          <h4 className="mb-2 text-xs font-medium text-gray-600">월별 Ticket 분포</h4>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={monthlyData} margin={{ top: 10, right: 20, left: 20, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="month" tick={{ fontSize: 14, fill: '#6B7280' }} />
              <YAxis tick={{ fontSize: 14, fill: '#6B7280' }} allowDecimals={false} />
              <Tooltip contentStyle={{ fontSize: 14, borderRadius: 8 }} />
              <Bar dataKey="count" fill={trackColor} name="건수" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* WBS 담당자 Top 10 */}
      <div className="mb-6">
        <h4 className="mb-2 text-xs font-medium text-gray-600">WBS 담당자 Top 10</h4>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="px-3 py-2 text-left font-medium text-gray-600">담당자</th>
                <th className="px-3 py-2 text-left font-medium text-gray-600">상태별 건수</th>
              </tr>
            </thead>
            <tbody>
              {wbsTop10.map((row) => (
                <tr key={row.assignee} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-3 py-2 text-gray-700">{row.assignee}</td>
                  <td className="px-3 py-2 text-gray-600">{formatStatusBreakdown(row.tickets)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* SKT/B 담당자 Top 10 */}
      <div>
        <h4 className="mb-2 text-xs font-medium text-gray-600">SKT/B 담당자 Top 10</h4>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="px-3 py-2 text-left font-medium text-gray-600">담당자</th>
                <th className="px-3 py-2 text-left font-medium text-gray-600">상태별 건수</th>
              </tr>
            </thead>
            <tbody>
              {sktbTop10.map((row) => (
                <tr key={row.assignee} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-3 py-2 text-gray-700">{row.assignee}</td>
                  <td className="px-3 py-2 text-gray-600">{formatStatusBreakdown(row.tickets)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ===== Main Component: TrackView =====

export default function TrackView() {
  const { filters } = useFilterContext();
  const { analysisResult } = useAnalysisContext();
  const [selectedTrack, setSelectedTrack] = useState<string | null>(null);

  // 상세설계 Ticket만 필터 (상태 필터 제외)
  const allTrackTickets = useMemo(() => {
    if (!analysisResult) return [];

    let tickets = analysisResult.tickets.filter((t) => t.taskType === '상세설계');

    // taskTypes 필터
    if (filters.taskTypes.length > 0 && !filters.taskTypes.includes('상세설계')) {
      return [];
    }

    // tracks 필터
    if (filters.tracks.length > 0) {
      tickets = tickets.filter((t) => filters.tracks.includes(t.track));
    }

    // detailSubTypes 필터
    if (filters.detailSubTypes.length > 0) {
      tickets = tickets.filter((t) => t.detailSubType !== null && filters.detailSubTypes.includes(t.detailSubType));
    }

    // wbsAssignees 필터
    if (filters.wbsAssignees.length > 0) {
      tickets = tickets.filter((t) => filters.wbsAssignees.includes(t.wbsAssignee));
    }

    // sktbAssignees 필터
    if (filters.sktbAssignees.length > 0) {
      tickets = tickets.filter((t) => filters.sktbAssignees.includes(t.sktbAssignee));
    }

    // sbfModules 필터
    if (filters.sbfModules.length > 0) {
      tickets = tickets.filter((t) => filters.sbfModules.includes(t.sbfModule));
    }

    // sbfTaskIds 필터
    if (filters.sbfTaskIds.length > 0) {
      tickets = tickets.filter((t) => filters.sbfTaskIds.includes(t.sbfTaskId));
    }

    // wbsLevel7s 필터
    if (filters.wbsLevel7s.length > 0) {
      tickets = tickets.filter((t) => filters.wbsLevel7s.includes(t.wbsLevel7));
    }

    return tickets;
  }, [analysisResult, filters]);

  // Track 분포 (TrackDistChart용)
  const trackDistData: TrackDistDataItem[] = useMemo(() => {
    const dist = computeTrackDistribution(allTrackTickets);
    return dist.items.map((item) => ({
      name: item.track,
      count: item.count,
      percentage: item.ratio * 100,
    }));
  }, [allTrackTickets]);

  // Track별 세부분류 분포 (TrackDetailSubTypeTable용)
  const trackDetailSubTypeData = useMemo(() => {
    const trackMap = new Map<string, { workflow: number; sbWork: number; otherDetail: number }>();

    for (const t of allTrackTickets) {
      if (!trackMap.has(t.track)) {
        trackMap.set(t.track, { workflow: 0, sbWork: 0, otherDetail: 0 });
      }
      const entry = trackMap.get(t.track)!;
      if (t.detailSubType === '업무 Flow') entry.workflow++;
      else if (t.detailSubType === 'SB 작업') entry.sbWork++;
      else entry.otherDetail++;
    }

    return Array.from(trackMap.entries())
      .map(([track, counts]) => ({
        track,
        workflow: counts.workflow,
        sbWork: counts.sbWork,
        otherDetail: counts.otherDetail,
        total: counts.workflow + counts.sbWork + counts.otherDetail,
      }))
      .sort((a, b) => {
        if (a.track === '미지정') return 1;
        if (b.track === '미지정') return -1;
        return a.track.localeCompare(b.track, 'ko');
      });
  }, [allTrackTickets]);

  // Track 월별 추이 데이터
  const trackMonthlyResult = useMemo<{ data: TrackMonthlyDataItem[]; tracks: string[] }>(() => {
    const monthTrackMap = new Map<string, Map<string, number>>();
    const trackSet = new Set<string>();

    for (const t of allTrackTickets) {
      const month = t.planStartDate?.substring(0, 7);
      if (!month) continue;
      trackSet.add(t.track);
      if (!monthTrackMap.has(month)) monthTrackMap.set(month, new Map());
      const trackMap = monthTrackMap.get(month)!;
      trackMap.set(t.track, (trackMap.get(t.track) || 0) + 1);
    }

    const months = Array.from(monthTrackMap.keys()).sort();
    const tracks = Array.from(trackSet).sort((a, b) => {
      if (a === '미지정') return 1;
      if (b === '미지정') return -1;
      return a.localeCompare(b, 'ko');
    });

    const data: TrackMonthlyDataItem[] = months.map((month) => {
      const entry: TrackMonthlyDataItem = { month };
      const trackMap = monthTrackMap.get(month)!;
      for (const track of tracks) {
        entry[track] = trackMap.get(track) || 0;
      }
      return entry;
    });

    return { data, tracks };
  }, [allTrackTickets]);

  // Track 색상 맵
  const trackColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    trackMonthlyResult.tracks.forEach((track, index) => {
      map[track] = TRACK_COLORS[index % TRACK_COLORS.length];
    });
    return map;
  }, [trackMonthlyResult.tracks]);

  // 미지정 Track 건수
  const unassignedCount = useMemo(() => {
    return allTrackTickets.filter((t) => t.track === '미지정').length;
  }, [allTrackTickets]);

  // 선택된 Track의 Tickets
  const selectedTrackTickets = useMemo(() => {
    if (!selectedTrack) return [];
    return allTrackTickets.filter((t) => t.track === selectedTrack);
  }, [allTrackTickets, selectedTrack]);

  // 선택된 Track의 색상
  const selectedTrackColor = selectedTrack ? (trackColorMap[selectedTrack] || TRACK_COLORS[0]) : TRACK_COLORS[0];

  if (!analysisResult) {
    return (
      <div className="flex items-center justify-center p-8">
        <p className="text-sm text-gray-500">데이터를 업로드해 주세요.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 헤더 */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-gray-800">Track 분석</h2>
        {unassignedCount > 0 && (
          <span className="text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded">
            미지정 Track: {unassignedCount}건
          </span>
        )}
      </div>

      {/* Track 월별 추이 (stacked bar) */}
      <TrackChart
        data={trackMonthlyResult.data}
        tracks={trackMonthlyResult.tracks}
        colors={trackColorMap}
        title="Track 월별 추이"
        stacked={true}
      />

      {/* Track 분포 차트 */}
      <TrackDistChart
        data={trackDistData}
        title={`전체 Ticket 건수 (${allTrackTickets.length}건)`}
        onBarClick={(name) => setSelectedTrack(name === selectedTrack ? null : name)}
        selectedItem={selectedTrack}
      />

      {/* 선택된 Track 상세 테이블 */}
      {selectedTrack && selectedTrackTickets.length > 0 && (
        <SelectedTrackAssigneeTable
          tickets={selectedTrackTickets}
          selectedTrack={selectedTrack}
          trackColor={selectedTrackColor}
          onClose={() => setSelectedTrack(null)}
        />
      )}

      {/* Track별 상세설계 분포 테이블 */}
      <TrackDetailSubTypeTable
        trackData={trackDetailSubTypeData}
        onTrackClick={(track) => setSelectedTrack(track === selectedTrack ? null : track)}
        selectedTrack={selectedTrack}
      />
    </div>
  );
}
