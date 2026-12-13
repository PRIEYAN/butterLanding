'use client';

import { useCallback, useState } from 'react';
import { DemoModal } from '../components/demo-modal';

const butterDBRepo = 'https://github.com/PRIEYAN/ButterDB';
const butterGatewayRepo = 'https://github.com/PRIEYAN/butter-gateway';

export default function Home() {
  const [demoOpen, setDemoOpen] = useState(false);
  const closeDemo = useCallback(() => setDemoOpen(false), []);

  return (
    <main>
      <nav className="site-nav shell" aria-label="Main navigation">
        <a className="wordmark" href="#hero" aria-label="butterDB home"><span className="mark">b</span> butterDB</a>
        <div className="nav-links">
          <a href="#system">The system</a>
          <a href="#purpose">Why it exists</a>
          <a className="nav-docs" href="/api-docs">API docs</a>
          <a className="nav-repo" href={butterDBRepo} target="_blank" rel="noreferrer">GitHub ↗</a>
        </div>
      </nav>

      <section id="hero" className="hero shell">
        <div className="hero-copy">
          <p className="eyebrow"><span className="status-dot" /> self-hosted object storage / beta</p>
          <h1>Storage that stays <em>yours.</em></h1>
          <p className="hero-lede">S3-compatible object storage that keeps its bytes in your own Telegram account. No hosted service. No shared credential. No third party in the path.</p>
          <div className="hero-actions">
            <a className="button button-primary" href={`${butterDBRepo}#quick-start`}>Get started <span>↗</span></a>
            <button className="button button-quiet" type="button" onClick={() => setDemoOpen(true)}><span className="play-icon">▶</span> Watch the demo</button>
          </div>
          <p className="micro-copy">Run the server. Own the Telegram account. Hold the keys.</p>
        </div>

        <div className="hero-visual" aria-label="A diagram showing an S3 client connecting to butterDB and Telegram">
          <div className="visual-topline"><span>butterDB / local instance</span><span className="visual-live">● linked</span></div>
          <div className="terminal-window">
            <div className="terminal-line dim">$ butterdbd serve</div>
            <div className="terminal-line"><span className="pink">→</span> S3 API listening <span className="blue">:9000</span></div>
            <div className="terminal-line"><span className="pink">→</span> admin API ready <span className="blue">:9443</span></div>
            <div className="terminal-line"><span className="pink">→</span> Telegram storage <span className="green">connected</span></div>
            <div className="terminal-rule" />
            <div className="terminal-line dim">bucket://photos/launch.png</div>
            <div className="terminal-line"><span className="green">PUT</span> committed <span className="muted">t=put / durable</span></div>
          </div>
          <div className="visual-foot"><span className="visual-chip">MTProto</span><span className="visual-arrow">→</span><span className="visual-chip">private channel</span><span className="visual-arrow">→</span><span className="visual-chip">your account</span></div>
        </div>
      </section>

      <section id="system" className="system-section shell section-pad">
        <div className="section-intro"><p className="eyebrow">01 / the system</p><h2>Two small repos.<br /><em>One clear purpose.</em></h2><p>Keep the storage engine close to the metal, then give your apps a simple door into it.</p></div>
        <div className="system-grid">
          <a className="product-card product-card-primary" href={butterDBRepo} target="_blank" rel="noreferrer">
            <div className="card-number">01</div><div className="card-icon">◈</div><h3>butterDB</h3><p>The self-hosted object store. It speaks S3, projects local state from Telegram history, and makes each bucket a private channel you control.</p><span className="card-link">Explore the engine ↗</span>
          </a>
          <div className="connector"><span>stores + serves</span><i>↘</i></div>
          <a className="product-card" href={butterGatewayRepo} target="_blank" rel="noreferrer">
            <div className="card-number">02</div><div className="card-icon">⌁</div><h3>ButterGateway</h3><p>The app-facing HTTP layer. It lets your browser or service create, read, update, and delete files without speaking Telegram directly.</p><span className="card-link">Open the gateway ↗</span>
          </a>
        </div>
        <div className="flow-line"><span>your app / S3 client</span><i>→</i><span>ButterGateway</span><i>→</i><span>butterDB</span><i>→</i><span>your Telegram</span></div>
      </section>

      <section id="purpose" className="purpose-section shell section-pad">
        <div className="purpose-statement"><p className="eyebrow">02 / the point of it</p><h2>Infrastructure without the landlord.</h2><p className="purpose-lede">butterDB exists for one reason: to make durable storage feel like a tool you own, not a room you rent. Your account, your channels, your keys, your decision.</p></div>
        <div className="purpose-meta"><div className="meta-row"><span>created by</span><strong>Prieyan</strong></div><div className="meta-row"><span>status</span><strong><span className="status-dot" /> beta / building in public</strong></div><div className="meta-row"><span>license</span><strong>Apache-2.0</strong></div><a className="button button-dark" href={butterDBRepo} target="_blank" rel="noreferrer">Read the project <span>↗</span></a></div>
      </section>

      <footer className="site-footer shell"><span>butterDB / by Prieyan</span><a href="/api-docs">API documentation ↗</a><a href="#hero">back to top ↑</a></footer>
      <DemoModal open={demoOpen} onClose={closeDemo} />
    </main>
  );
}
