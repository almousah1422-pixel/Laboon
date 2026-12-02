import { Component, type ReactNode, type ErrorInfo } from 'react';
import { Alert, Button } from '../../../../packages/design-system';
export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(_error: Error, _info: ErrorInfo) { /* No user data or credentials are logged. */ }
  render() {
    if (this.state.failed) return <main className="site-shell page" data-site-brand="2026"><h1>تعذّر عرض الصفحة</h1><Alert tone="error">حدث خطأ أثناء تحميل الواجهة. أعد تحميل الصفحة للمحاولة مجددًا.</Alert><div className="actions"><Button onClick={() => window.location.reload()}>إعادة تحميل الصفحة</Button></div></main>;
    return this.props.children;
  }
}
