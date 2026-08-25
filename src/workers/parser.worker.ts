import { parseExcelBuffer, type ParseExcelResult } from '../core/parser';
import type { CriticalError } from '../core/types';

/** Main thread → Worker 메시지 타입 */
export interface WorkerInputMessage {
  type: 'parse';
  buffer: ArrayBuffer;
}

/** Worker → Main thread 메시지 타입 */
export type WorkerOutputMessage =
  | { type: 'progress'; stage: string; percent: number }
  | { type: 'result'; data: ParseExcelResult }
  | { type: 'error'; error: CriticalError };

self.onmessage = (event: MessageEvent<WorkerInputMessage>) => {
  const { type, buffer } = event.data;

  if (type !== 'parse') {
    return;
  }

  try {
    // Stage 1: 파싱 시작
    self.postMessage({
      type: 'progress',
      stage: 'parsing',
      percent: 10,
    } satisfies WorkerOutputMessage);

    const result = parseExcelBuffer(buffer);

    // Stage 2: 데이터 추출 완료
    self.postMessage({
      type: 'progress',
      stage: 'extracting',
      percent: 50,
    } satisfies WorkerOutputMessage);

    // Stage 3: 완료
    self.postMessage({
      type: 'progress',
      stage: 'complete',
      percent: 100,
    } satisfies WorkerOutputMessage);

    self.postMessage({
      type: 'result',
      data: result,
    } satisfies WorkerOutputMessage);
  } catch (error) {
    const criticalError: CriticalError = {
      type: 'read_failure',
      message:
        error instanceof Error
          ? error.message
          : 'Excel 파일을 읽는 중 알 수 없는 오류가 발생했습니다.',
    };

    self.postMessage({
      type: 'error',
      error: criticalError,
    } satisfies WorkerOutputMessage);
  }
};
