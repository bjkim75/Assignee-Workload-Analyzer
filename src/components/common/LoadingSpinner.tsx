interface LoadingSpinnerProps {
  message?: string;
}

interface ProgressBarProps {
  percent: number;
  stage?: string;
}

export function LoadingSpinner({ message }: LoadingSpinnerProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-8">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-blue-600" />
      {message && (
        <p className="text-sm text-gray-500">{message}</p>
      )}
    </div>
  );
}

export function ProgressBar({ percent, stage }: ProgressBarProps) {
  const clampedPercent = Math.min(100, Math.max(0, percent));

  return (
    <div className="w-full">
      {stage && (
        <p className="mb-1 text-xs text-gray-500">{stage}</p>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200">
        <div
          className="h-full rounded-full bg-blue-600 transition-all duration-300"
          style={{ width: `${clampedPercent}%` }}
        />
      </div>
      <p className="mt-1 text-right text-xs text-gray-400">{clampedPercent}%</p>
    </div>
  );
}
