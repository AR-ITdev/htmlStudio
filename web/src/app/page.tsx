import Link from "next/link";

export default function Home() {
  return (
    <div className="marketing-page" id="top">
      <header className="site-header">
        <div className="container header-inner">
          <Link className="brand-lockup" href="/" aria-label="Landing Builder, homepage">
            <span className="brand-mark" aria-hidden="true">LB</span>
            <span className="brand-name">Landing Builder</span>
          </Link>
          <nav className="site-nav" aria-label="Navigazione principale">
            <a href="#come-funziona">Come funziona</a>
            <a href="#strumenti">Cosa puoi fare</a>
            <Link className="button button-small button-dark" href="/studio">Apri lo studio</Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="hero-section">
          <div className="container hero-grid">
            <div className="hero-copy">
              <p className="eyebrow"><span className="eyebrow-dot" /> Il tuo punto di partenza, senza codice</p>
              <h1>La tua landing page.<br /><span>Senza scrivere codice.</span></h1>
              <p className="hero-intro">Parti dalla tua attività, definisci la struttura e dai forma ai contenuti con una guida semplice. Guarda il risultato mentre lo costruisci e scarica i file del tuo progetto.</p>
              <div className="hero-actions">
                <Link className="button button-accent" href="/studio">Apri lo studio <span aria-hidden="true">↗</span></Link>
                <a className="text-link" href="#come-funziona">Scopri come funziona <span aria-hidden="true">↓</span></a>
              </div>
              <ul className="hero-points" aria-label="Punti di forza">
                <li><span aria-hidden="true">✓</span> Un percorso guidato</li>
                <li><span aria-hidden="true">✓</span> Anteprima sempre aggiornata</li>
                <li><span aria-hidden="true">✓</span> I file restano sul tuo computer</li>
              </ul>
            </div>

            <div className="hero-visual" aria-label="Esempio visivo dell'editor e dell'anteprima">
              <div className="visual-orbit orbit-one" />
              <div className="visual-orbit orbit-two" />
              <div className="floating-note note-top"><span className="note-icon">✳</span><span>Un passo alla volta</span></div>
              <div className="browser-card">
                <div className="browser-bar">
                  <span className="browser-dots" aria-hidden="true"><i /><i /><i /></span>
                  <span className="browser-address">anteprima della tua pagina</span>
                  <span className="live-pill"><i /> Live</span>
                </div>
                <div className="sample-page">
                  <div className="sample-nav"><span className="sample-logo">Studio Aurora</span><span className="sample-nav-link">Servizi&nbsp;&nbsp;&nbsp; Contatti</span></div>
                  <div className="sample-hero">
                    <span className="sample-kicker">Consulenza · Progetti · Persone</span>
                    <h2>Un progetto<br />alla tua misura.</h2>
                    <p>Un esempio prende forma mentre scegli la struttura della tua pagina.</p>
                    <span className="sample-button">Parliamone <b aria-hidden="true">↗</b></span>
                  </div>
                  <div className="sample-bottom">
                    <div><span className="sample-line long" /><span className="sample-line short" /></div>
                    <div className="sample-stamp" aria-hidden="true">01</div>
                  </div>
                </div>
              </div>
              <div className="floating-note note-bottom"><span className="color-chip" aria-hidden="true" /><span>Contenuti e stile, come vuoi tu</span></div>
            </div>
          </div>
        </section>

        <section className="trust-strip" aria-label="Caratteristiche del prodotto">
          <div className="container trust-inner">
            <p>Per chi ha un&apos;idea da mettere online, non una riga di codice da scrivere.</p>
            <span className="trust-divider" aria-hidden="true" />
            <span>Guidato</span>
            <span>Visuale</span>
            <span>Locale</span>
          </div>
        </section>

        <section className="section-block how-section" id="come-funziona">
          <div className="container">
            <div className="section-heading">
              <p className="eyebrow">Come funziona</p>
              <h2>Dalla prima idea<br />alla pagina pronta.</h2>
              <p>Non devi sapere da dove iniziare: Landing Builder ti accompagna nelle scelte, lasciandoti il controllo del risultato.</p>
            </div>
            <div className="steps-grid">
              <article className="step-card">
                <span className="step-number">01</span>
                <div className="step-icon icon-compass" aria-hidden="true"><span /></div>
                <h3>Trova il tuo punto di partenza</h3>
                <p>Scegli l&apos;attività e ricevi una struttura da cui iniziare, oppure parti da una pagina vuota.</p>
              </article>
              <article className="step-card">
                <span className="step-number">02</span>
                <div className="step-icon icon-edit" aria-hidden="true"><span /></div>
                <h3>Costruisci la tua pagina</h3>
                <p>Organizza le sezioni, compila i campi guidati e personalizza testi, colori e layout.</p>
              </article>
              <article className="step-card">
                <span className="step-number">03</span>
                <div className="step-icon icon-export" aria-hidden="true"><span /></div>
                <h3>Controlla e scarica</h3>
                <p>Segui l&apos;anteprima mentre lavori e, quando sei soddisfatto, ottieni i file del progetto.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="section-block feature-section" id="strumenti">
          <div className="container feature-grid">
            <div className="feature-art" aria-hidden="true">
              <div className="feature-window">
                <div className="feature-window-top"><span /><span /><span /><b>La tua pagina</b></div>
                <div className="feature-window-body">
                  <div className="feature-sidebar"><i className="sidebar-active" /><i /><i /><i /></div>
                  <div className="feature-canvas">
                    <div className="canvas-heading" />
                    <div className="canvas-copy" />
                    <div className="canvas-cta" />
                    <div className="canvas-cards"><i /><i /><i /></div>
                  </div>
                </div>
              </div>
              <div className="feature-caption"><span className="caption-check">✓</span> Le sezioni prendono forma, una alla volta.</div>
            </div>
            <div className="feature-copy">
              <p className="eyebrow">Tu scegli. La pagina si aggiorna.</p>
              <h2>Creato per essere semplice.<br /><span>Flessibile quando ti serve.</span></h2>
              <p>Puoi concentrarti sui contenuti e sull&apos;aspetto, senza perderti nei dettagli tecnici. Se vuoi più controllo, il codice resta disponibile come modalità avanzata.</p>
              <ul className="feature-list">
                <li><span className="list-check">✓</span><span><b>Una struttura chiara</b><small>Organizza e riordina le sezioni in pochi passaggi.</small></span></li>
                <li><span className="list-check">✓</span><span><b>Un&apos;anteprima che ti segue</b><small>Controlla il risultato su desktop, tablet e telefono.</small></span></li>
                <li><span className="list-check">✓</span><span><b>Il tuo progetto, in locale</b><small>I contenuti restano nel browser e non vengono inviati a server.</small></span></li>
              </ul>
              <Link className="text-link" href="/studio">Vai allo studio <span aria-hidden="true">↗</span></Link>
            </div>
          </div>
        </section>

        <section className="local-section">
          <div className="container local-inner">
            <div className="local-mark" aria-hidden="true"><span /><span /><span /></div>
            <div>
              <p className="eyebrow">Il tuo progetto, sul tuo computer</p>
              <h2>Scarichi i file.<br />Li porti con te.</h2>
              <p>La prima versione si usa online nel browser. I progetti esportati vengono salvati sul tuo computer; quando vuoi riprenderli, li carichi di nuovo nell&apos;app.</p>
            </div>
            <Link className="button button-outline-light" href="/studio">Scopri lo studio <span aria-hidden="true">↗</span></Link>
          </div>
        </section>

        <section className="closing-section">
          <div className="container closing-inner">
            <p className="eyebrow">La tua idea merita una pagina</p>
            <h2>Inizia da quello che sai.<br /><span>Al resto ti guidiamo.</span></h2>
            <p>Prova il percorso e immagina come potrebbe essere la tua landing page.</p>
            <Link className="button button-accent" href="/studio">Apri lo studio <span aria-hidden="true">↗</span></Link>
            <span className="closing-spark spark-left" aria-hidden="true">✳</span>
            <span className="closing-spark spark-right" aria-hidden="true">✳</span>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <Link className="brand-lockup" href="/" aria-label="Landing Builder, homepage">
            <span className="brand-mark" aria-hidden="true">LB</span>
            <span className="brand-name">Landing Builder</span>
          </Link>
          <p>Editor web · I dati del progetto restano nel browser</p>
          <a className="footer-top" href="#top">Torna su ↑</a>
        </div>
      </footer>
    </div>
  );
}
