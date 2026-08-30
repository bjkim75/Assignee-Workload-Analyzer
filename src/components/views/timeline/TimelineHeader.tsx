import type { TimeScale } from '../../../core/sbf/timelineLayout';
import { computeTodayMarker } from '../../../core/sbf/timelineLayout';

interface TimelineHeaderProps {
  /** 날짜→픽셀 스케일 (눈금/전체 폭 정보 포함) */
  scale: TimeScale;
  /** 왼쪽 고정 컬럼 폭(px). 예: 240 */
  leftColWidth: number;
}

/**
 * 날짜 눈금 헤더 (R5.1/R5.3/R5.4).
 *
 * 레이아웃:
 *   - 루트는 flex 행이며 `sticky top-0`으로 세로 스크롤 시 상단 고정된다.
 *   - 좌상단 코너 셀은 `sticky top-0 left-0`로 이중 고정(z-30), 폭 leftColWidth.
 *   - 우측 눈금 영역은 relative, 폭 = scale.totalWidth. 각 tick을 absolute(left=tick.x)로
 *     세로 구분선 + 라벨(text-[10px])로 배치한다.
 *   - today marker: computeTodayMarker가 null이 아니면 해당 x에 빨간 세로선과 상단 "오늘" 라벨.
 *
 * 참고: today marker의 body 관통 세로선은 이 컴포넌트가 아니라 메인 뷰(9.1)에서
 *   동일한 x(computeTodayMarker) 기준으로 그린다. 여기서는 헤더 내 표시만 담당한다.
 */
export function TimelineHeader({ scale, leftColWidth }: TimelineHeaderProps) {
  const todayX = computeTodayMarker(new Date(), scale);

  return (
    <div className="sticky top-0 z-20 flex h-8 border-b border-gray-200 bg-white">
      {/* 좌상단 코너 셀: 세로+가로 이중 고정 */}
      <div
        className="sticky left-0 top-0 z-30 flex flex-shrink-0 items-center border-r border-gray-200 bg-white px-2 text-[11px] font-medium text-gray-600"
        style={{ width: leftColWidth }}
      >
        기간
      </div>

      {/* 우측 눈금 영역 */}
      <div className="relative flex-shrink-0" style={{ width: scale.totalWidth }}>
        {scale.ticks.map((tick) => (
          <div
            key={tick.date.getTime()}
            className="absolute top-0 bottom-0 border-l border-gray-200"
            style={{ left: tick.x }}
          >
            <span className="absolute left-1 top-1 whitespace-nowrap text-[10px] text-gray-500">
              {tick.label}
            </span>
          </div>
        ))}

        {/* 오늘 날짜선(헤더 표시): 범위 내일 때만 */}
        {todayX !== null && (
          <div
            className="absolute top-0 bottom-0 z-10 w-px bg-red-400"
            style={{ left: todayX }}
          >
            <span className="absolute -left-3 top-0 whitespace-nowrap rounded-sm bg-red-400 px-1 text-[9px] leading-tight text-white">
              오늘
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
