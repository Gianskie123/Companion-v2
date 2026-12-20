import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
  screenName?: string;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Something went wrong while displaying this screen.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Screen error boundary caught:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="max-w-lg rounded-2xl border border-red-200 bg-red-50 p-6 space-y-3"
        >
          <div className="flex items-center gap-2 font-semibold text-red-900">
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
            This screen ran into an error
          </div>
          <p className="text-sm text-red-800">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-red-300 bg-white px-4 text-sm font-medium text-red-900 hover:bg-red-100"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
