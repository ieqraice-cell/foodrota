import { Component, type ErrorInfo, type ReactNode } from 'react';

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
    return { hasError: true, message: error.message || 'Erro inesperado na interface.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-16 max-w-md rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-100">
            Algo deu errado
          </h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.assign('/')}
            className="mt-5 rounded-xl bg-[#EA1D2C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#c81623]"
          >
            Voltar ao início
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
