/** 필수 시트명 */
export const REQUIRED_SHEET_NAME = 'N NOVA T기획 WBS Structure';

/** 필수 컬럼 13개 */
export const REQUIRED_COLUMNS = [
  '키',
  '요약',
  '[N]진척집계대상',
  '상태',
  '[N]계획시작일',
  '[N]계획종료일',
  '[N]SKT/B점검일',
  '[N]WBS 담당자',
  '[N]SKT/B 담당자',
  '[N]SBF_도메인',
  '[N]SBF_업무ID/명',
  '[N]WBS Level6',
  '[N]WBS Level7',
] as const;

/** 담당자/Track 미지정 시 표시 레이블 */
export const UNASSIGNED_LABEL = '미지정';

/** 최종완료 상태 값 */
export const COMPLETION_STATUS = '최종완료';
