import React, { Component, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      let parsedMsg = this.state.message;
      try {
        const obj = JSON.parse(this.state.message);
        if (obj?.error) {
          parsedMsg = `Database permission or sync issue (${obj.operationType} on ${obj.path || 'record'}): ${obj.error}`;
        }
      } catch {
        // use raw message
      }

      return (
        <div className="min-h-screen bg-[#F5F4EF] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white rounded-2xl border border-[#17243A]/10 shadow-sm p-8 space-y-4">
            <div className="flex items-center gap-3 text-[#D94B45]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-xl font-semibold text-[#17243A]">Something interrupted your study session</h2>
            </div>
            <p className="text-sm text-[#435066] leading-relaxed">{parsedMsg}</p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#17243A] text-white text-sm font-medium hover:bg-[#17243A]/90 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload DeutschQuest
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
