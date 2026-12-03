import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Keep a rendering failure actionable without exposing record values or stack traces. */
export default class RenderBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(_error: Error, _info: ErrorInfo) { console.error('AyurSutra could not render this view.'); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="min-h-screen grid place-items-center p-6"><section className="max-w-md rounded-3xl bg-white p-8 space-y-4" role="alert">
      <h1 className="text-2xl font-semibold">Let’s reconnect your care</h1>
      <p>This view could not load. Reload the application to try again.</p>
      <button className="rounded-xl bg-emerald-800 text-white px-5 py-3" onClick={() => window.location.reload()}>Reload application</button>
      <a className="block underline" href="/">Back to home</a>
    </section></main>;
  }
}
