import { useMemo, useState } from 'react';
import { useAnalysisContext } from '../../context/AnalysisContext';
import type { DataQualityWarning, ParsedTicket } from '../../core/types';

/** 그룹핑 키 (missing_date와 invalid_date_range를 하나로 묶음) */
type WarningGroup =
  | 'date_error'
  | 'missing_assignee'
  | 'missing_track'
  | 'unclassified_row'
  | 'completion_no_assignee'
  | 'duplicate_suspect';

const WARNING_GROUP_LABELS: Record<WarningGroup, string> = {
  date_error: '날짜 오류',
  missing_assignee: '담당자 미기입',
  missing_track: 'Track 미기입',
  unclassified_row: '분류 불가',
  completion_no_assignee: '점검일有 + 담당자無',
  duplicate_suspect: '중복 의심',
};

const WARNING_GROUP_DESCRIPTIONS: Record<WarningGroup, string> = {
  date_error: '계획시작일 또는 계획종료일이 누락되었거나 종료일이 시작일보다 이른 행',
  missing_assignee: '담당자 필드가 비어 있어 "미지정"으로 처리된 행',
  missing_track: 'Track(WBS Level6) 값이 비어 있어 "미지정"으로 처리된 행',
  unclassified_row: '요약 접두사가 분류 규칙에 맞지 않아 분석에서 제외된 행',
  completion_no_assignee: 'SKT/B점검일은 존재하나 SKT/B 담당자가 미기입된 행',
  duplicate_suspect: '동일한 SBF_업무ID/명 또는 유사 조건이 감지된 행',
};

const WARNING_GROUP_COLORS: Record<WarningGroup, string> = {
  date_error: 'bg-red-50 border-red-200 text-red-800',
  missing_assignee: 'bg-yellow-50 border-yellow-200 text-yellow-800',
  missing_track: 'bg-orange-50 border-orange-200 text-orange-800',
  unclassified_row: 'bg-gray-50 border-gray-200 text-gray-800',
  completion_no_assignee: 'bg-purple-50 border-purple-200 text-purple-800',
  duplicate_suspect: 'bg-blue-50 border-blue-200 text-blue-800',
};

const WARNING_GROUP_BADGE_COLORS: Record<WarningGroup, string> = {
  date_error: 'bg-red-100 text-red-700',
  missing_assignee: 'bg-yellow-100 text-yellow-700',
  missing_track: 'bg-orange-100 text-orange-700',
  unclassified_row: 'bg-gray-100 text-gray-700',
  completion_no_assignee: 'bg-purple-100 text-purple-700',
  duplicate_suspect: 'bg-blue-100 text-blue-700',
};

function getWarningGroup(type: DataQualityWarning['type']): WarningGroup {
  if (type === 'missing_date' || type === 'invalid_date_range') return 'date_error';
  return type;
}

/** 경고 그룹 순서 */
const GROUP_ORDER: WarningGroup[] = [
  'date_error',
  'missing_assignee',
  'missing_track',
  'unclassified_row',
  'completion_no_assignee',
  'duplicate_suspect',
];

export default function DataQualityView() {
  const { analysisResult } = useAnalysisContext();
  const [expandedGroups, setExpandedGroups] = useState<Set<WarningGroup>>(new Set());
  const [showExcludedRows, setShowExcludedRows] = useState(true);

  // 제외된 행 (taskType이 null인 Ticket)
  const excludedTickets = useMemo<ParsedTicket[]>(() => {
    if (!analysisResult) return [];
    return analysisResult.tickets.filter((t) => t.taskType === null);
  }, [analysisResult]);

  // 경고를 유형별로 그룹핑
  const groupedWarnings = useMemo(() => {
    if (!analysisResult) return new Map<WarningGroup, DataQualityWarning[]>();

    const groups = new Map<WarningGroup, DataQualityWarning[]>();
    for (const group of GROUP_ORDER) {
      groups.set(group, []);
    }

    for (const warning of analysisResult.warnings) {
      const group = getWarningGroup(warning.type);
      const list = groups.get(group);
      if (list) {
        list.push(warning);
      }
    }

    return groups;
  }, [analysisResult]);

  // 비어있지 않은 그룹만 표시
  const activeGroups = useMemo(() => {
    return GROUP_ORDER.filter((g) => {
      const list = groupedWarnings.get(g);
      return list && list.length > 0;
    });
  }, [groupedWarnings]);

  const toggleGroup = (group: WarningGroup) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(group)) {
        next.delete(group);
      } else {
        next.add(group);
      }
      return next;
    });
  };

  if (!analysisResult) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900">데이터 품질</h2>
        <p className="mt-2 text-sm text-gray-500">
          파일을 업로드하면 데이터 품질 정보가 표시됩니다.
        </p>
      </div>
    );
  }

  const totalWarnings = analysisResult.warnings.length;
  const totalExcluded = excludedTickets.length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900">데이터 품질</h2>
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-yellow-100 px-3 py-1 text-xs font-medium text-yellow-800">
            경고 {totalWarnings}건
          </span>
          <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700">
            제외 {totalExcluded}건
          </span>
        </div>
      </div>

      {/* 경고 요약 카드 */}
      {totalWarnings === 0 && totalExcluded === 0 && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4">
          <p className="text-sm font-medium text-green-800">
            데이터 품질 문제가 감지되지 않았습니다.
          </p>
        </div>
      )}

      {/* Data Quality Warnings - 유형별 그룹핑 */}
      {activeGroups.length > 0 && (
        <section>
          <h3 className="mb-3 text-sm font-medium text-gray-600">
            데이터 품질 경고 ({totalWarnings}건)
          </h3>
          <div className="space-y-3">
            {activeGroups.map((group) => {
              const warnings = groupedWarnings.get(group) || [];
              const isExpanded = expandedGroups.has(group);

              return (
                <div
                  key={group}
                  className={`rounded-lg border ${WARNING_GROUP_COLORS[group]}`}
                >
                  {/* 그룹 헤더 */}
                  <button
                    type="button"
                    onClick={() => toggleGroup(group)}
                    className="flex w-full items-center justify-between px-4 py-3 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">
                        {WARNING_GROUP_LABELS[group]}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${WARNING_GROUP_BADGE_COLORS[group]}`}
                      >
                        {warnings.length}건
                      </span>
                    </div>
                    <svg
                      className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </button>

                  {/* 그룹 설명 + 상세 리스트 */}
                  {isExpanded && (
                    <div className="border-t border-inherit px-4 pb-3 pt-2">
                      <p className="mb-2 text-xs opacity-70">
                        {WARNING_GROUP_DESCRIPTIONS[group]}
                      </p>
                      <div className="max-h-64 overflow-y-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-inherit">
                              <th className="pb-1 pr-3 text-left font-medium">행 번호</th>
                              <th className="pb-1 pr-3 text-left font-medium">Ticket ID</th>
                              <th className="pb-1 text-left font-medium">상세 내용</th>
                            </tr>
                          </thead>
                          <tbody>
                            {warnings.map((w, idx) => (
                              <tr key={`${w.ticketId}-${idx}`} className="border-b border-inherit/50 last:border-b-0">
                                <td className="py-1 pr-3 tabular-nums">{w.rowNumber}</td>
                                <td className="py-1 pr-3 font-mono">{w.ticketId}</td>
                                <td className="py-1">{w.message}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 제외된 행 목록 */}
      {totalExcluded > 0 && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-medium text-gray-600">
              제외된 행 ({totalExcluded}건)
            </h3>
            <button
              type="button"
              onClick={() => setShowExcludedRows(!showExcludedRows)}
              className="text-xs text-blue-600 hover:text-blue-800"
            >
              {showExcludedRows ? '접기' : '펼치기'}
            </button>
          </div>

          {showExcludedRows && (
            <div className="rounded-lg border border-gray-200 bg-white">
              <div className="max-h-96 overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-gray-50">
                    <tr className="border-b border-gray-200">
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">
                        행 번호
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">
                        Ticket ID
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">
                        요약
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">
                        제외 사유
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {excludedTickets.map((ticket) => (
                      <tr key={ticket.id} className="hover:bg-gray-50">
                        <td className="px-3 py-2 text-xs tabular-nums text-gray-600">
                          {ticket.originalRowNumber}
                        </td>
                        <td className="px-3 py-2 text-xs font-mono text-gray-700">
                          {ticket.id}
                        </td>
                        <td className="max-w-xs truncate px-3 py-2 text-xs text-gray-700" title={ticket.summary}>
                          {ticket.summary || '(빈값)'}
                        </td>
                        <td className="px-3 py-2 text-xs text-gray-500">
                          상위기획/상세설계에 해당하지 않는 요약 접두사
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 유형별 경고 분포 요약 차트 */}
      {activeGroups.length > 0 && (
        <section>
          <h3 className="mb-3 text-sm font-medium text-gray-600">경고 유형 분포</h3>
          <div className="rounded-lg border border-gray-200 bg-white p-4">
            <div className="space-y-2">
              {activeGroups.map((group) => {
                const warnings = groupedWarnings.get(group) || [];
                const percentage = totalWarnings > 0
                  ? Math.round((warnings.length / totalWarnings) * 100)
                  : 0;

                return (
                  <div key={group} className="flex items-center gap-3">
                    <span className="w-36 text-xs text-gray-600 truncate">
                      {WARNING_GROUP_LABELS[group]}
                    </span>
                    <div className="flex-1">
                      <div className="h-4 w-full rounded-full bg-gray-100">
                        <div
                          className={`h-4 rounded-full ${getBarColor(group)}`}
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                    <span className="w-16 text-right text-xs tabular-nums text-gray-600">
                      {warnings.length}건 ({percentage}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function getBarColor(group: WarningGroup): string {
  switch (group) {
    case 'date_error':
      return 'bg-red-400';
    case 'missing_assignee':
      return 'bg-yellow-400';
    case 'missing_track':
      return 'bg-orange-400';
    case 'unclassified_row':
      return 'bg-gray-400';
    case 'completion_no_assignee':
      return 'bg-purple-400';
    case 'duplicate_suspect':
      return 'bg-blue-400';
  }
}
