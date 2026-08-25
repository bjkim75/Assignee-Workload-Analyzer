import { useState, useCallback, useRef, useEffect } from 'react';
import type { ParseExcelResult } from '../core/parser';
import type { CriticalError } from '../core/types';
import type { WorkerOutputMessage } from '../workers/parser.worker';

export interface FileUploadProgress {
  stage: string;
  percent: number;
}

export interface UseFileUploadReturn {
  parseFile: (file: File) => void;
  progress: FileUploadProgress | null;
  result: ParseExcelResult | null;
  error: CriticalError | null;
  isLoading: boolean;
}

/**
 * Web Worker를 사용하여 Excel 파일을 비동기적으로 파싱하는 React Hook.
 *
 * - Worker 인스턴스를 생성하여 UI 블로킹 없이 파싱 수행
 * - 진행 상태(progress), 결과(result), 오류(error) 상태를 추적
 * - 컴포넌트 언마운트 시 Worker를 자동으로 정리
 */
export function useFileUpload(): UseFileUploadReturn {
  const [progress, setProgress] = useState<FileUploadProgress | null>(null);
  const [result, setResult] = useState<ParseExcelResult | null>(null);
  const [error, setError] = useState<CriticalError | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const workerRef = useRef<Worker | null>(null);

  // 컴포넌트 언마운트 시 Worker 정리
  useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, []);

  const parseFile = useCallback((file: File) => {
    // 이전 상태 초기화
    setProgress(null);
    setResult(null);
    setError(null);
    setIsLoading(true);

    // 이전 Worker가 있다면 종료
    if (workerRef.current) {
      workerRef.current.terminate();
    }

    // 새 Worker 인스턴스 생성
    const worker = new Worker(
      new URL('../workers/parser.worker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<WorkerOutputMessage>) => {
      const message = event.data;

      switch (message.type) {
        case 'progress':
          setProgress({ stage: message.stage, percent: message.percent });
          break;
        case 'result':
          setResult(message.data);
          setIsLoading(false);
          break;
        case 'error':
          setError(message.error);
          setIsLoading(false);
          break;
      }
    };

    worker.onerror = (event: ErrorEvent) => {
      setError({
        type: 'read_failure',
        message: event.message || 'Web Worker에서 알 수 없는 오류가 발생했습니다.',
      });
      setIsLoading(false);
    };

    // File을 ArrayBuffer로 읽어서 Worker에 전달
    const reader = new FileReader();

    reader.onload = () => {
      const buffer = reader.result as ArrayBuffer;
      worker.postMessage({ type: 'parse', buffer }, [buffer]);
    };

    reader.onerror = () => {
      setError({
        type: 'read_failure',
        message: '파일을 읽는 데 실패했습니다. 파일이 손상되었거나 접근할 수 없습니다.',
      });
      setIsLoading(false);
    };

    reader.readAsArrayBuffer(file);
  }, []);

  return { parseFile, progress, result, error, isLoading };
}
