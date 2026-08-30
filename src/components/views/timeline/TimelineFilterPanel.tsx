import type { TimelineFilter } from '../../../core/sbf/timelineLayout';

// ===== Timeline Filter Panel =====

interface TimelineFilterPanelProps {
  filter: TimelineFilter;
  onChange: (f: TimelineFilter) => void;
  onReset: () => void;
}

/**
 * 타임라인 필터 패널.
 * 도메인 칸반 FilterPanel과 동일한 UI 패턴(WBS/SKT·B 담당자, 업무 ID input + 초기화).
 *
 * 순수 프레젠테이션 컴포넌트로, 상태와 콜백을 props로 받는다(탭 로컬 state로 관리).
 */
export function TimelineFilterPanel({
  filter,
  onChange,
  onReset,
}: TimelineFilterPanelProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="text"
        placeholder="WBS 담당자"
        value={filter.wbsAssignee}
        onChange={(e) => onChange({ ...filter, wbsAssignee: e.target.value })}
        className="rounded border border-gray-300 px-2 py-1 text-sm focus:border-blue-400 focus:outline-none"
      />
      <input
        type="text"
        placeholder="SKT/B 담당자"
        value={filter.sktbAssignee}
        onChange={(e) => onChange({ ...filter, sktbAssignee: e.target.value })}
        className="rounded border border-gray-300 px-2 py-1 text-sm focus:border-blue-400 focus:outline-none"
      />
      <input
        type="text"
        placeholder="업무 ID"
        value={filter.sbfTaskId}
        onChange={(e) => onChange({ ...filter, sbfTaskId: e.target.value })}
        className="rounded border border-gray-300 px-2 py-1 text-sm focus:border-blue-400 focus:outline-none"
      />
      <button
        type="button"
        onClick={onReset}
        className="rounded bg-gray-200 px-2 py-1 text-sm text-gray-700 hover:bg-gray-300"
      >
        필터 초기화
      </button>
    </div>
  );
}
