import {diagnostic,safeError} from '../../../../packages/core/diagnostics';
import { Component, type ReactNode, type ErrorInfo } from 'react';
import { Alert, Button } from '../../../../packages/design-system';
export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, _info: ErrorInfo) { diagnostic('render-error',{operation:'render',...safeError(error)}); }
  render() {
    if (this.state.failed) return <main className="site-shell page" data-site-brand="2026"><h1>تعذّر عرض الصفحة</h1><Alert tone="error">تعذّر تحميل الواجهة أو ملفات إصدارها. تحقق من الاتصال ثم أعد التحميل عندما يكون ذلك مناسبًا لك.</Alert><div className="actions"><Button onClick={() => {diagnostic('retry-click',{operation:'render'});window.location.reload();}}>إعادة تحميل الصفحة</Button></div></main>;
    return this.props.children;
  }
}
