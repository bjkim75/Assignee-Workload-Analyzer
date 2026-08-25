import type { CriticalError, DataQualityWarning } from '../../core/types';

interface CriticalErrorProps {
  error: CriticalError;
}

interface WarningProps {
  warnings: DataQualityWarning[];
  maxDisplay?: number;
}

export function CriticalErrorMessage({ error }: CriticalErrorProps) {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4" role="alert">
      <div className="flex items-start gap-3">
        <span className="text-red-500 text-lg shrink-0">⚠</span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-red-800">
            {getErrorTitle(error.type)}
          </h3>
          <p className="mt-1 text-sm text-red-700">{error.message}</p>
          {error.details && error.details.length > 0 && (
            <ul className="mt-2 list-disc list-inside text-sm text-red-600 space-y-0.5">
              {error.details.map((detail, i) => (
                <li key={i}>{detail}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export function WarningMessage({ warnings, maxDisplay = 5 }: WarningProps) {
  const displayed = warnings.slice(0, maxDisplay);
  const remaining = warnings.length - maxDisplay;

  return (
    <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4" role="alert">
      <div className="flex items-start gap-3">
        <span className="text-yellow-500 text-lg shrink-0">⚡</span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-yellow-800">
            데이터 품질 경고 ({warnings.length}건)
          </h3>
          <ul className="mt-2 space-y-1">
            {displayed.map((warning, i) => (
              <li key={i} className="text-sm text-yellow-700">
                행 {warning.rowNumber}: {warning.message}
              </li>
            ))}
          </ul>
          {remaining > 0 && (
            <p className="mt-2 text-xs text-yellow-600">
              외 {remaining}건 추가 경고...
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function getErrorTitle(type: CriticalError['type']): string {
  switch (type) {
    case 'invalid_format':
      return '파일 형식 오류';
    case 'read_failure':
      return '파일 읽기 실패';
    case 'missing_sheet':
      return '시트 누락';
    case 'missing_columns':
      return '필수 컬럼 누락';
    default:
      return '오류 발생';
  }
}
