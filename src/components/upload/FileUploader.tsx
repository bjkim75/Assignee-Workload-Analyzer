import { useState, useRef, useCallback, type DragEvent, type ChangeEvent } from 'react';
import { ProgressBar } from '../common/LoadingSpinner';
import { CriticalErrorMessage } from '../common/ErrorMessage';
import type { CriticalError } from '../../core/types';

interface FileUploaderProps {
  onFileSelect: (file: File) => void;
  isLoading: boolean;
  progress: { stage: string; percent: number } | null;
  error: CriticalError | null;
  onReset: () => void;
}

export function FileUploader({
  onFileSelect,
  isLoading,
  progress,
  error,
  onReset,
}: FileUploaderProps) {
  const [dragOver, setDragOver] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    (file: File) => {
      if (!file.name.endsWith('.xlsx')) {
        return;
      }
      setSelectedFileName(file.name);
      onFileSelect(file);
    },
    [onFileSelect]
  );

  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOver(false);

      const file = e.dataTransfer.files[0];
      if (file) {
        handleFile(file);
      }
    },
    [handleFile]
  );

  const handleInputChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        handleFile(file);
      }
    },
    [handleFile]
  );

  const handleBrowseClick = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const handleReset = useCallback(() => {
    setSelectedFileName(null);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
    onReset();
  }, [onReset]);

  const getProgressStageLabel = (stage: string): string => {
    switch (stage) {
      case 'parsing':
        return 'Excel 파일 파싱 중...';
      case 'validating':
        return '스키마 검증 중...';
      case 'processing':
        return '데이터 분석 중...';
      case 'complete':
        return '처리 완료';
      default:
        return stage;
    }
  };

  return (
    <div className="mx-auto max-w-lg">
      {/* 드래그 앤 드롭 영역 */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative rounded-lg border-2 border-dashed p-10 text-center transition-colors ${
          dragOver
            ? 'border-blue-400 bg-blue-50'
            : 'border-gray-300 bg-white hover:border-gray-400'
        } ${isLoading ? 'pointer-events-none opacity-70' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx"
          onChange={handleInputChange}
          className="hidden"
          aria-label="Excel 파일 선택"
        />

        <div className="flex flex-col items-center gap-3">
          <div className="text-4xl text-gray-400">📊</div>
          <div>
            <p className="text-sm text-gray-600">
              WBS Excel 파일을 여기에 끌어다 놓거나 아래 버튼을 클릭하세요
            </p>
            <button
              type="button"
              onClick={handleBrowseClick}
              disabled={isLoading}
              className="mt-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              파일 선택
            </button>
          </div>
          <p className="text-xs text-gray-400">.xlsx 형식만 지원됩니다</p>
        </div>
      </div>

      {/* 선택된 파일명 표시 */}
      {selectedFileName && !error && (
        <div className="mt-3 flex items-center justify-between rounded-md bg-gray-50 px-3 py-2">
          <span className="text-sm text-gray-700 truncate">
            📄 {selectedFileName}
          </span>
          {!isLoading && (
            <button
              type="button"
              onClick={handleReset}
              className="ml-2 text-xs text-gray-500 hover:text-gray-700"
            >
              다른 파일 업로드
            </button>
          )}
        </div>
      )}

      {/* 진행 상태 표시 */}
      {isLoading && progress && (
        <div className="mt-4">
          <ProgressBar
            percent={progress.percent}
            stage={getProgressStageLabel(progress.stage)}
          />
        </div>
      )}

      {/* 오류 메시지 표시 */}
      {error && (
        <div className="mt-4 space-y-3">
          <CriticalErrorMessage error={error} />
          <button
            type="button"
            onClick={handleReset}
            className="w-full rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            다른 파일 업로드
          </button>
        </div>
      )}
    </div>
  );
}

