import { Component, type ReactNode } from 'react';

/** An error on one screen shows what happened and leaves the menu working. */
export class Safe extends Component<{ children: ReactNode; /** Shown instead of the whole message. */ instead?: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (this.props.instead !== undefined) return this.props.instead;
    const text = `${error.message}\n${(error.stack ?? '').split('\n').slice(0, 6).join('\n')}`;
    return (
      <main><section className="card"><h2>Ten ekran się wywalił</h2><p>Dane są bezpieczne. Odśwież stronę, a jeśli to wróci, skopiuj błąd i wyślij go autorowi.</p>
        <pre className="crash">{text}</pre>
        <div className="actions"><button type="button" className="primary" onClick={() => location.reload()}>Odśwież</button><button type="button" className="ghost" onClick={() => void navigator.clipboard.writeText(text)}>Skopiuj błąd</button></div>
      </section></main>
    );
  }
}
