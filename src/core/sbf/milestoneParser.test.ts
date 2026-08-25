import { describe, it, expect } from 'vitest';
import { parseBracketSections, parseMilestone } from './milestoneParser';

describe('parseBracketSections', () => {
  it('대괄호 구간을 배열로 파싱한다', () => {
    const result = parseBracketSections('[1.1.3.1.2]-[업무 Flow]-[초안 작성]-[결제 처리]');
    expect(result).toEqual(['1.1.3.1.2', '업무 Flow', '초안 작성', '결제 처리']);
  });

  it('빈 대괄호는 제외한다', () => {
    const result = parseBracketSections('[1.1.1]-[]-[분석]');
    expect(result).toEqual(['1.1.1', '분석']);
  });

  it('대괄호가 없으면 빈 배열을 반환한다', () => {
    expect(parseBracketSections('no brackets')).toEqual([]);
  });

  it('공백이 포함된 구간을 trim한다', () => {
    const result = parseBracketSections('[ 1.1.1 ]-[ 요구사항 정의 ]');
    expect(result).toEqual(['1.1.1', '요구사항 정의']);
  });
});

describe('parseMilestone - 상위기획', () => {
  it('[1.1.1.2]-[MNO 기획]-[분석/요구사항 정의]를 요구사항 정의로 매핑한다', () => {
    const result = parseMilestone('[1.1.1.2]-[MNO 기획]-[분석/요구사항 정의]', '상위기획', null);
    expect(result.matched).toBe(true);
    expect(result.category).toBe('상위기획');
    // '분석/요구사항 정의'에서 '요구사항 정의' 또는 '분석' 매칭
  });

  it('알 수 없는 상위기획 단계는 기타로 분류한다', () => {
    const result = parseMilestone('[1.1.1.5]-[MNO 기획]-[알수없는단계]', '상위기획', null);
    expect(result.matched).toBe(false);
    expect(result.category).toBe('상위기획');
    expect(result.standardName).toBe('기타');
    expect(result.rawText).toContain('알수없는단계');
  });
});

describe('parseMilestone - 업무 Flow', () => {
  it('업무Flow 초안 작성을 Flow 초안으로 매핑한다', () => {
    const result = parseMilestone('[1.1.3.1.2]-[업무 Flow]-[업무Flow 초안 작성]-[결제]', '상세설계', '업무 Flow');
    expect(result.matched).toBe(true);
    expect(result.category).toBe('업무Flow');
    expect(result.standardName).toBe('Flow 초안');
  });

  it('업무Flow 상세 작성을 Flow 상세로 매핑한다', () => {
    const result = parseMilestone('[1.1.3.1.3]-[업무 Flow]-[업무Flow 상세 작성]-[인증]', '상세설계', '업무 Flow');
    expect(result.matched).toBe(true);
    expect(result.standardName).toBe('Flow 상세');
  });

  it('업무Flow 상세보완을 Flow 상세보완으로 매핑한다', () => {
    const result = parseMilestone('[1.1.3.1.4]-[업무 Flow]-[업무Flow 상세보완 작성]-[결제]', '상세설계', '업무 Flow');
    expect(result.matched).toBe(true);
    expect(result.standardName).toBe('Flow 상세보완');
  });

  it('업무Flow Revise를 Flow Revise로 매핑한다', () => {
    const result = parseMilestone('[1.1.3.1.5]-[업무 Flow]-[업무Flow Revise]-[결제]', '상세설계', '업무 Flow');
    expect(result.matched).toBe(true);
    expect(result.standardName).toBe('Flow Revise');
  });
});

describe('parseMilestone - SB 작업', () => {
  it('스토리보드 작성 v0.2(초안)을 SB v0.2로 매핑한다', () => {
    const result = parseMilestone('[1.1.3.11.1]-[SB 작업]-[스토리보드 작성 v0.2(초안)]-[결제]', '상세설계', 'SB 작업');
    expect(result.matched).toBe(true);
    expect(result.category).toBe('SB작업');
    expect(result.standardName).toBe('SB v0.2');
  });

  it('스토리보드 작성 v0.8(본안)을 SB v0.8로 매핑한다', () => {
    const result = parseMilestone('[1.1.3.11.2]-[SB 작업]-[스토리보드 작성 v0.8(본안)]-[결제]', '상세설계', 'SB 작업');
    expect(result.matched).toBe(true);
    expect(result.standardName).toBe('SB v0.8');
  });

  it('스토리보드 작성 v1.0(최종)을 SB v1.0으로 매핑한다', () => {
    const result = parseMilestone('[1.1.3.11.3]-[SB 작업]-[스토리보드 작성 v1.0(최종)]-[결제]', '상세설계', 'SB 작업');
    expect(result.matched).toBe(true);
    expect(result.standardName).toBe('SB v1.0');
  });

  it('figma 디자인을 Figma로 매핑한다', () => {
    const result = parseMilestone('[1.1.3.11.4]-[SB 작업]-[figma 디자인]-[결제]', '상세설계', 'SB 작업');
    expect(result.matched).toBe(true);
    expect(result.standardName).toBe('Figma');
  });

  it('스토리보드 Revise를 SB Revise로 매핑한다', () => {
    const result = parseMilestone('[1.1.3.11.5]-[SB 작업]-[스토리보드 Revise]-[결제]', '상세설계', 'SB 작업');
    expect(result.matched).toBe(true);
    expect(result.standardName).toBe('SB Revise');
  });

  it('figma 디자인 Revise를 Figma Revise로 매핑한다', () => {
    const result = parseMilestone('[1.1.3.11.6]-[SB 작업]-[figma 디자인 Revise]-[결제]', '상세설계', 'SB 작업');
    expect(result.matched).toBe(true);
    expect(result.standardName).toBe('Figma Revise');
  });
});

describe('parseMilestone - 미분류', () => {
  it('분류 불가 시 기타로 분류하고 원본 보존한다', () => {
    const result = parseMilestone('[1.1.3.1.99]-[업무 Flow]-[알수없는작업]-[기타]', '상세설계', '업무 Flow');
    expect(result.matched).toBe(false);
    expect(result.standardName).toBe('기타');
    expect(result.rawText).toContain('알수없는작업');
  });

  it('대괄호가 없는 요약은 기타로 분류한다', () => {
    const result = parseMilestone('일반 텍스트', '상세설계', '업무 Flow');
    expect(result.matched).toBe(false);
    expect(result.standardName).toBe('기타');
  });
});
