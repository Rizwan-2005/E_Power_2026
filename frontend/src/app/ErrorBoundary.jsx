import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import Button from '../shared/components/ui/Button.jsx';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('Unhandled UI error:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface-canvas flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-gray-200 shadow-card p-8 text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-red-50 text-red-700 flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" strokeWidth={1.75} />
            </div>
            <h1 className="text-xl font-bold text-ink-primary mb-2">Something went wrong</h1>
            <p className="text-sm text-ink-secondary mb-6">
              An unexpected error interrupted the page. Please reload to continue.
            </p>
            <Button onClick={this.handleReload} className="w-full justify-center">
              <RotateCcw className="w-4 h-4 mr-2" />
              Reload Application
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
