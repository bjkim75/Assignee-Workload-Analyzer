import { describe, it, expect } from 'vitest';
import { classifyTaskType } from './classifier';

describe('classifyTaskType', () => {
  describe('상위기획 분류', () => {
    it('[1.1.1]로 시작하면 상위기획으로 분류한다', () => {
      const result = classifyTaskType('[1.1.1] 기획 작업');
      expect(result.taskType).toBe('상위기획');
      expect(result.detailSubType).toBeNull();
      expect(result.excluded).toBe(false);
    });

    it('[1.1.1.x] 하위 항목도 상위기획으로 분류한다', () => {
      const result = classifyTaskType('[1.1.1.2]-[MNO 기획]-[T기획]-[분석/요구사항 정의]');
      expect(result.taskType).toBe('상위기획');
      expect(result.excluded).toBe(false);
    });

    it('[1.1.1.x.x.x] 깊은 하위 항목도 상위기획으로 분류한다', () => {
      const result = classifyTaskType('[1.1.1.2.1.1]-[요건 수집]-[전체 업무 현황 취합]-[고객]');
      expect(result.taskType).toBe('상위기획');
      expect(result.excluded).toBe(false);
    });
  });

  describe('상세설계 / 업무 Flow 분류', () => {
    it('[1.1.3.1]로 시작하면 업무 Flow로 분류한다', () => {
      const result = classifyTaskType('[1.1.3.1] 업무 Flow 작업');
      expect(result.taskType).toBe('상세설계');
      expect(result.detailSubType).toBe('업무 Flow');
      expect(result.excluded).toBe(false);
    });

    it('[1.1.3.1.x] 하위 항목도 업무 Flow로 분류한다', () => {
      const result = classifyTaskType('[1.1.3.1.2]-[업무 Flow]-[결제 처리]');
      expect(result.taskType).toBe('상세설계');
      expect(result.detailSubType).toBe('업무 Flow');
      expect(result.excluded).toBe(false);
    });
  });

  describe('상세설계 / SB 작업 분류', () => {
    it('[1.1.3.11]로 시작하면 SB 작업으로 분류한다', () => {
      const result = classifyTaskType('[1.1.3.11] SB 작업');
      expect(result.taskType).toBe('상세설계');
      expect(result.detailSubType).toBe('SB 작업');
      expect(result.excluded).toBe(false);
    });

    it('[1.1.3.11.x] 하위 항목도 SB 작업으로 분류한다', () => {
      const result = classifyTaskType('[1.1.3.11.3]-[SB 작업]-[인증 모듈]');
      expect(result.taskType).toBe('상세설계');
      expect(result.detailSubType).toBe('SB 작업');
      expect(result.excluded).toBe(false);
    });
  });

  describe('[1.1.3.11] vs [1.1.3.1] 오분류 방지', () => {
    it('[1.1.3.11]이 [1.1.3.1]로 잘못 분류되지 않는다', () => {
      const result = classifyTaskType('[1.1.3.11] SB 작업 상세');
      expect(result.taskType).toBe('상세설계');
      expect(result.detailSubType).toBe('SB 작업');
      expect(result.detailSubType).not.toBe('업무 Flow');
    });

    it('[1.1.3.11.5]도 업무 Flow가 아닌 SB 작업이다', () => {
      const result = classifyTaskType('[1.1.3.11.5]-[SB]-[세부항목]');
      expect(result.detailSubType).toBe('SB 작업');
    });
  });

  describe('상세설계 / 기타 상세설계 분류', () => {
    it('[1.1.3.2]로 시작하면 기타 상세설계로 분류한다', () => {
      const result = classifyTaskType('[1.1.3.2] 기타 상세');
      expect(result.taskType).toBe('상세설계');
      expect(result.detailSubType).toBe('기타 상세설계');
      expect(result.excluded).toBe(false);
    });

    it('[1.1.3]로 시작하고 세부 패턴에 해당하지 않으면 기타 상세설계로 분류한다', () => {
      const result = classifyTaskType('[1.1.3] 상세 일반');
      expect(result.taskType).toBe('상세설계');
      expect(result.detailSubType).toBe('기타 상세설계');
      expect(result.excluded).toBe(false);
    });

    it('[1.1.3.5.2] 등 다른 번호도 기타 상세설계로 분류한다', () => {
      const result = classifyTaskType('[1.1.3.5.2]-[상세]-[기타 항목]');
      expect(result.taskType).toBe('상세설계');
      expect(result.detailSubType).toBe('기타 상세설계');
    });
  });

  describe('제외(excluded) 처리', () => {
    it('[1.2.1]로 시작하면 제외 처리한다', () => {
      const result = classifyTaskType('[1.2.1] 다른 업무');
      expect(result.taskType).toBeNull();
      expect(result.excluded).toBe(true);
    });

    it('[1.1]-[MNO 기획]은 상위기획도 상세설계도 아니므로 제외한다', () => {
      const result = classifyTaskType('[1.1]-[MNO 기획]-[T기획]');
      expect(result.taskType).toBeNull();
      expect(result.excluded).toBe(true);
    });

    it('빈 문자열은 제외 처리한다', () => {
      const result = classifyTaskType('');
      expect(result.excluded).toBe(true);
    });

    it('대괄호 없는 일반 텍스트는 제외 처리한다', () => {
      const result = classifyTaskType('no bracket');
      expect(result.excluded).toBe(true);
    });
  });

  describe('앞뒤 공백 처리', () => {
    it('앞뒤 공백이 있어도 올바르게 분류한다', () => {
      const result = classifyTaskType('  [1.1.1] 기획 작업  ');
      expect(result.taskType).toBe('상위기획');
      expect(result.excluded).toBe(false);
    });
  });
});
