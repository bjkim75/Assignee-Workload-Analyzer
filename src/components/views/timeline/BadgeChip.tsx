import type { BadgeKind } from '../../../core/sbf/timelineLayout';

interface BadgeChipProps {
  kind: BadgeKind;
}

/**
 * 다중 Track 케이스를 표시하는 작은 칩.
 * - 'review': 완료 후 Review 재정의 → "Review" (주황 계열)
 * - 'move'  : 취소 후 이동      → "이동"   (회색/빨강 계열)
 */
export function BadgeChip({ kind }: BadgeChipProps) {
  const isReview = kind === 'review';
  const label = isReview ? 'Review' : '이동';
  const colorClass = isReview
    ? 'bg-orange-100 text-orange-700'
    : 'bg-red-100 text-red-600';

  return (
    <span
      className={`inline-block rounded text-[9px] font-semibold px-1 leading-tight ${colorClass}`}
    >
      {label}
    </span>
  );
}

export default BadgeChip;
