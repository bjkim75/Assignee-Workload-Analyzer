import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import type { AnalysisResult, CriticalError } from '../core/types';

interface AnalysisContextValue {
  analysisResult: AnalysisResult | null;
  isLoading: boolean;
  error: CriticalError | null;
  fileName: string | null;
  setAnalysisResult: (result: AnalysisResult) => void;
  setError: (error: CriticalError) => void;
  setLoading: (loading: boolean) => void;
  reset: () => void;
}

const AnalysisContext = createContext<AnalysisContextValue | undefined>(undefined);

export function AnalysisProvider({ children }: { children: ReactNode }) {
  const [analysisResult, setAnalysisResultState] = useState<AnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setErrorState] = useState<CriticalError | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const setAnalysisResult = useCallback((result: AnalysisResult) => {
    setAnalysisResultState(result);
    setFileName(result.metadata.fileName);
    setErrorState(null);
    setIsLoading(false);
  }, []);

  const setError = useCallback((err: CriticalError) => {
    setErrorState(err);
    setAnalysisResultState(null);
    setIsLoading(false);
  }, []);

  const setLoading = useCallback((loading: boolean) => {
    setIsLoading(loading);
    if (loading) {
      setErrorState(null);
    }
  }, []);

  const reset = useCallback(() => {
    setAnalysisResultState(null);
    setIsLoading(false);
    setErrorState(null);
    setFileName(null);
  }, []);

  const value: AnalysisContextValue = {
    analysisResult,
    isLoading,
    error,
    fileName,
    setAnalysisResult,
    setError,
    setLoading,
    reset,
  };

  return (
    <AnalysisContext.Provider value={value}>
      {children}
    </AnalysisContext.Provider>
  );
}

export function useAnalysisContext(): AnalysisContextValue {
  const context = useContext(AnalysisContext);
  if (!context) {
    throw new Error('useAnalysisContext must be used within an AnalysisProvider');
  }
  return context;
}
