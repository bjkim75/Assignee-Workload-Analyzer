import { describe, it, expect } from 'vitest';
import { determineStatus } from './statusDeterminer';
import { COMPLETION_STATUS } from '../utils/constants';

describe('determineStatus', () => {
  it('inspectionDate가 유효한 날짜이면 분석 상태를 "최종완료"로, isCompleted를 true로 반환한다', () => {
    const result = determineStatus('진행중', '2026-03-15');
    expect(result.analysisStatus).toBe(COMPLETION_STATUS);
    expect(result.isCompleted).toBe(true);
  });

  it('inspectionDate가 null이면 원본 상태를 유지하고 isCompleted를 false로 반환한다', () => {
    const result = determineStatus('진행중', null);
    expect(result.analysisStatus).toBe('진행중');
    expect(result.isCompleted).toBe(false);
  });

  it('inspectionDate가 빈 문자열이면 원본 상태를 유지하고 isCompleted를 false로 반환한다', () => {
    const result = determineStatus('대기', '');
    expect(result.analysisStatus).toBe('대기');
    expect(result.isCompleted).toBe(false);
  });

  it('원본 상태가 "완료"이고 점검일이 있으면 분석 상태는 "최종완료"이다', () => {
    const result = determineStatus('완료', '2026-05-01');
    expect(result.analysisStatus).toBe(COMPLETION_STATUS);
    expect(result.isCompleted).toBe(true);
  });

  it('원본 상태가 "대기"이고 점검일이 없으면 분석 상태는 "대기"이다', () => {
    const result = determineStatus('대기', null);
    expect(result.analysisStatus).toBe('대기');
    expect(result.isCompleted).toBe(false);
  });

  it('원본 상태가 "진행중"이고 점검일이 있으면 분석 상태를 덮어쓴다', () => {
    const result = determineStatus('진행중', '2026-01-10');
    expect(result.analysisStatus).toBe(COMPLETION_STATUS);
    expect(result.isCompleted).toBe(true);
  });

  it('원본 상태와 무관하게 점검일 존재 시 항상 "최종완료"를 반환한다', () => {
    const statuses = ['진행중', '완료', '대기', '검토중', ''];
    for (const status of statuses) {
      const result = determineStatus(status, '2026-07-20');
      expect(result.analysisStatus).toBe(COMPLETION_STATUS);
      expect(result.isCompleted).toBe(true);
    }
  });

  it('원본 상태와 무관하게 점검일 없으면 항상 원본 상태를 유지한다', () => {
    const statuses = ['진행중', '완료', '대기', '검토중'];
    for (const status of statuses) {
      const result = determineStatus(status, null);
      expect(result.analysisStatus).toBe(status);
      expect(result.isCompleted).toBe(false);
    }
  });
});
