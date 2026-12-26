import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorStack: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      errorStack: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || String(error),
      errorStack: error?.stack || '',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[history-snapshots ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            backgroundColor: '#151a20',
            color: '#e8edf2',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: '640px',
              width: '100%',
              backgroundColor: '#1f2630',
              border: '1px solid #c84a42',
              borderRadius: '8px',
              padding: '20px 24px',
              boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
            }}
          >
            <h2 style={{ margin: '0 0 8px', fontSize: '18px', color: '#f4c95d' }}>
              页面渲染发生异常
            </h2>
            <p style={{ margin: '0 0 12px', fontSize: '13px', color: '#b7c4d1' }}>
              可能是某条历史数据字段缺失或时间线计算出错。请检查上方报错信息后刷新重试。
            </p>
            <pre
              style={{
                margin: '0 0 14px',
                padding: '12px',
                backgroundColor: '#12161b',
                borderRadius: '6px',
                fontSize: '12px',
                color: '#ff9b95',
                overflowX: 'auto',
                whiteSpace: 'pre-wrap',
              }}
            >
              {this.state.errorMessage}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                backgroundColor: '#2f6aa3',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                padding: '8px 16px',
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              重新加载页面
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
