import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Keep a rendering failure actionable without exposing record values or stack traces. */
export default class RenderBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(_error: Error, _info: ErrorInfo) { console.error('AyurSutra could not render this view.'); }
  render() {
    if (!this.state.failed) return this.props.children;
    const hi = document.documentElement.lang === 'hi';
    return <main className="account-shell"><section className="account-card" role="alert">
      <h1>{hi ? 'यह पृष्ठ नहीं खुल सका' : 'This view could not load'}</h1>
      <p>{hi ? 'फिर कोशिश करने के लिए पृष्ठ दोबारा लोड करें।' : 'Reload the application to try again.'}</p>
      <button className="premium-button" onClick={() => window.location.reload()}>{hi ? 'दोबारा लोड करें' : 'Reload application'}</button>
      <a className="wellness-back" href="/">{hi ? 'मुख्य पृष्ठ पर लौटें' : 'Back to home'}</a>
    </section></main>;
  }
}
