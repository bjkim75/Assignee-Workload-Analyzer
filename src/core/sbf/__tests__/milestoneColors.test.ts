import { describe, it, expect } from 'vitest';
import {
  resolveColumn,
  getBarColorClass,
  getColumnHeaderBg,
  MILESTONE_TO_COLUMN,
  REVISE_MAPPING,
} from '../milestoneColors';

// ============================================================
// milestoneColors 회귀 테스트
//
// 도메인 칸반보드(DomainKanbanView)에서 공용 모듈로 추출된
// resolveColumn / getBarColorClass / getColumnHeaderBg 가
// 추출 전 로직과 동일하게 동작하는지 보장한다.
//
// Validates: Requirements 6.2
// ============================================================

describe('resolveColumn (구 getColumnForTicket)', () => {
  describe('Revise 계열은 isRevise=true 로 매핑된다', () => {
    it("'Flow Revise' → flow_supplement, isRevise=true", () => {
      expect(resolveColumn('Flow Revise', '진행중')).toEqual({
        columnId: 'flow_supplement',
        isRevise: true,
      });
    });

    it("'SB Revise' → sb_v10, isRevise=true", () => {
      expect(resolveColumn('SB Revise', '진행중')).toEqual({
        columnId: 'sb_v10',
        isRevise: true,
      });
    });

    it("'Figma Revise' → figma, isRevise=true", () => {
      expect(resolveColumn('Figma Revise', '진행중')).toEqual({
        columnId: 'figma',
        isRevise: true,
      });
    });
  });

  describe('일반 milestone은 isRevise=false 로 매핑된다', () => {
    const cases: Array<[string, string]> = [
      ['Flow 초안', 'flow_draft'],
      ['Flow 상세', 'flow_detail'],
      ['Flow 상세보완', 'flow_supplement'],
      ['SB v0.2', 'sb_v02'],
      ['SB v0.8', 'sb_v08'],
      ['SB v1.0', 'sb_v10'],
      ['Figma', 'figma'],
    ];

    it.each(cases)("'%s' → %s, isRevise=false", (standardName, expectedColumn) => {
      expect(resolveColumn(standardName, '진행중')).toEqual({
        columnId: expectedColumn,
        isRevise: false,
      });
    });
  });

  describe('milestone 매칭이 없을 때 fallbackStatus로 waiting 판정', () => {
    it.each(['대기', '향후계획', '일정미지정'])(
      "매칭 없음 + '%s' → waiting, isRevise=false",
      (status) => {
        expect(resolveColumn('알수없는milestone', status)).toEqual({
          columnId: 'waiting',
          isRevise: false,
        });
      },
    );

    it("매칭 없음 + 그 외 상태('진행중') → 기본 waiting, isRevise=false", () => {
      expect(resolveColumn('알수없는milestone', '진행중')).toEqual({
        columnId: 'waiting',
        isRevise: false,
      });
    });

    it('매칭 없음 + 빈 상태 → 기본 waiting, isRevise=false', () => {
      expect(resolveColumn('', '')).toEqual({
        columnId: 'waiting',
        isRevise: false,
      });
    });
  });

  it('Revise 매핑이 일반 milestone 매핑보다 우선한다', () => {
    // REVISE_MAPPING과 MILESTONE_TO_COLUMN에 동시에 키가 존재할 경우
    // Revise가 우선 매칭되어야 한다. 현재 데이터셋에는 겹치는 키가 없으므로
    // 우선순위 로직 자체를 검증하기 위해 실제 매핑 순서를 확인한다.
    const overlapping = Object.keys(REVISE_MAPPING).filter(
      (k) => k in MILESTONE_TO_COLUMN,
    );
    // 데이터상 겹치는 키가 없음을 기록(추후 데이터 변경 시 우선순위 재확인 유도)
    expect(overlapping).toEqual([]);

    // Revise 계열은 항상 isRevise=true 로 반환되어 일반 매핑 경로를 타지 않는다.
    for (const reviseName of Object.keys(REVISE_MAPPING)) {
      const result = resolveColumn(reviseName, '진행중');
      expect(result.isRevise).toBe(true);
      expect(result.columnId).toBe(REVISE_MAPPING[reviseName]);
    }
  });
});

describe('getBarColorClass (막대 배경/테두리 색상 체계)', () => {
  it('waiting = 회색 계열', () => {
    expect(getBarColorClass('waiting')).toBe('bg-gray-400 border-gray-600');
  });

  it.each(['flow_draft', 'flow_detail', 'flow_supplement'])(
    'flow_* (%s) = 보라 계열',
    (columnId) => {
      expect(getBarColorClass(columnId)).toBe('bg-purple-400 border-purple-600');
    },
  );

  it.each(['sb_v02', 'sb_v08', 'sb_v10'])('sb_* (%s) = 주황 계열', (columnId) => {
    expect(getBarColorClass(columnId)).toBe('bg-orange-400 border-orange-600');
  });

  it('figma = 초록 계열', () => {
    expect(getBarColorClass('figma')).toBe('bg-green-400 border-green-600');
  });

  it('알 수 없는 컬럼 id → 기본 회색 계열', () => {
    expect(getBarColorClass('unknown')).toBe('bg-gray-400 border-gray-600');
  });
});

describe('getColumnHeaderBg (헤더 배경 색상 체계)', () => {
  it('waiting = bg-gray-100', () => {
    expect(getColumnHeaderBg('waiting')).toBe('bg-gray-100 border-b-gray-400');
  });

  it.each(['flow_draft', 'flow_detail', 'flow_supplement'])(
    'flow_* (%s) = 보라 계열 헤더',
    (columnId) => {
      expect(getColumnHeaderBg(columnId)).toBe('bg-purple-50 border-b-purple-400');
    },
  );

  it.each(['sb_v02', 'sb_v08', 'sb_v10'])('sb_* (%s) = 주황 계열 헤더', (columnId) => {
    expect(getColumnHeaderBg(columnId)).toBe('bg-orange-50 border-b-orange-400');
  });

  it('figma = 초록 계열 헤더', () => {
    expect(getColumnHeaderBg('figma')).toBe('bg-green-50 border-b-green-400');
  });

  it('알 수 없는 컬럼 id → 기본 회색 헤더', () => {
    expect(getColumnHeaderBg('unknown')).toBe('bg-gray-100 border-b-gray-400');
  });
});
