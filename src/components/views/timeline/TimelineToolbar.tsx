import type { TimeUnit } from '../../../core/sbf/timelineLayout';

// ===== Timeline Toolbar =====

interface TimelineToolbarProps {
  onExpandAll: () => void;
  onCollapseAll: () => void;
  groupByDomain: boolean;
  onToggleGroupByDomain: () => void;
  unit: TimeUnit;
  onUnitChange: (u: TimeUnit) => void;
}

/**
 * 타임라인 상단 툴바.
 * - 전체 펼치기 / 전체 닫기
 * - 분과 그룹 해제 토글
 * - 주/월 단위 전환
 *
 * 순수 프레젠테이션 컴포넌트로, 상태와 콜백을 props로 받는다.
 */
export function TimelineToolbar({
  onExpandAll,
  onCollapseAll,
  groupByDomain,
  onToggleGroupByDomain,
  unit,
  onUnitChange,
}: TimelineToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* 전체 펼치기 / 닫기 */}
      <button
        type="button"
        onClick={onExpandAll}
        className="rounded border border-gray-300 px-3 py-1 text-sm hover:bg-gray-50"
      >
        전체 펼치기
      </button>
      <button
        type="button"
        onClick={onCollapseAll}
        className="rounded border border-gray-300 px-3 py-1 text-sm hover:bg-gray-50"
      >
        전체 닫기
      </button>

      <span className="mx-1 text-gray-300">|</span>

      {/* 분과 그룹 해제 토글 */}
      <button
        type="button"
        onClick={onToggleGroupByDomain}
        aria-pressed={!groupByDomain}
        className={`rounded border px-3 py-1 text-sm font-medium transition-colors ${
          groupByDomain
            ? 'border-gray-300 text-gray-700 hover:bg-gray-50'
            : 'border-blue-400 bg-blue-50 text-blue-700'
        }`}
      >
        {groupByDomain ? '분과 그룹 해제' : '분과 그룹 사용'}
      </button>

      <span className="mx-1 text-gray-300">|</span>

      {/* 주 / 월 단위 전환 */}
      <div className="inline-flex overflow-hidden rounded border border-gray-300">
        <button
          type="button"
          onClick={() => onUnitChange('week')}
          aria-pressed={unit === 'week'}
          className={`px-3 py-1 text-sm font-medium transition-colors ${
            unit === 'week'
              ? 'bg-blue-500 text-white'
              : 'bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          주
        </button>
        <button
          type="button"
          onClick={() => onUnitChange('month')}
          aria-pressed={unit === 'month'}
          className={`border-l border-gray-300 px-3 py-1 text-sm font-medium transition-colors ${
            unit === 'month'
              ? 'bg-blue-500 text-white'
              : 'bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          월
        </button>
      </div>
    </div>
  );
}
