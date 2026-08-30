import type { TooltipModel } from '../../../core/sbf/timelineLayout';

interface TimelineTooltipProps {
  model: TooltipModel;
  /** hover 위치 절대 좌표 (커서 x) */
  x: number;
  /** hover 위치 절대 좌표 (커서 y) */
  y: number;
}

/** 커서와 팝오버 사이 오프셋(px) */
const OFFSET = 12;
/** 화면 밖으로 나가지 않도록 대략 잡은 팝오버 최대 폭/높이(px) */
const APPROX_WIDTH = 280;
const APPROX_HEIGHT = 220;

interface RowProps {
  label: string;
  value: string;
}

function Row({ label, value }: RowProps) {
  return (
    <div className="flex gap-2">
      <span className="shrink-0 text-gray-500">{label}</span>
      <span className="min-w-0 break-words text-gray-800">{value || '-'}</span>
    </div>
  );
}

/**
 * hover 위치 근처에 절대 배치되는 툴팁 팝오버(단일 인스턴스).
 * 화면 밖으로 나가지 않도록 커서 오른쪽/아래를 기본으로 하되 경계를 넘으면 반대편으로 뒤집는다.
 */
export function TimelineTooltip({ model, x, y }: TimelineTooltipProps) {
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : APPROX_WIDTH;
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : APPROX_HEIGHT;

  let left = x + OFFSET;
  if (left + APPROX_WIDTH > viewportWidth) {
    left = Math.max(0, x - OFFSET - APPROX_WIDTH);
  }

  let top = y + OFFSET;
  if (top + APPROX_HEIGHT > viewportHeight) {
    top = Math.max(0, y - OFFSET - APPROX_HEIGHT);
  }

  return (
    <div
      className="pointer-events-none fixed z-50 w-64 rounded border border-gray-200 bg-white p-2 text-xs shadow-lg"
      style={{ left, top }}
      role="tooltip"
    >
      <div className="mb-1 border-b border-gray-100 pb-1 font-semibold text-gray-900 break-words">
        {model.milestoneName || '-'}
      </div>
      <div className="flex flex-col gap-0.5">
        <Row label="Jira Key" value={model.jiraKey} />
        <Row label="원본상태" value={model.originalStatus} />
        <Row label="분석상태" value={model.analysisStatus} />
        <Row label="계획기간" value={`${model.planStart || '-'} ~ ${model.planEnd || '-'}`} />
        <Row label="WBS 담당자" value={model.wbsAssignee} />
        <Row label="SKT/B 담당자" value={model.sktbAssignee} />
      </div>
    </div>
  );
}

export default TimelineTooltip;
