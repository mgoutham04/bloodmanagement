// Public landing screen for the academic blood bank management prototype.
import { Link } from "react-router-dom";
import Icon from "../components/Icons.jsx";

export default function Home() {
  return (
    <div className="landing-page">
      <header className="landing-nav">
        <Link className="brand" to="/"><span className="brand-mark"><Icon name="drop" size={23} /></span><span className="brand-copy"><strong>lifeline</strong><small>blood bank system</small></span></Link>
        <div><Link className="landing-signin" to="/login">Login</Link><Link className="button button-primary" to="/login?role=requester">Request Blood <Icon name="arrow" size={17} /></Link></div>
      </header>
      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> SMARTER BLOOD BANK OPERATIONS</div>
            <h1>Manage Blood Stock.<br /><span>Reduce Wastage.<br className="hero-mobile-break" /> Respond Faster.</span></h1>
            <p className="hero-description">Coordinate blood inventory, monitor approaching expiry dates, and manage hospital blood requests from one clear, connected workspace.</p>
            <div className="hero-actions"><Link to="/login" className="button button-primary">Login <Icon name="arrow" size={17} /></Link><Link to="/login?role=requester" className="button button-secondary">Request Blood</Link></div>
            <div className="hero-proof"><span className="proof-avatars"><i>BB</i><i>HC</i><i>+</i></span><span>One workspace for<br /><strong>blood bank coordination</strong></span></div>
          </div>
          <div className="hero-visual">
            <div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" />
            <div className="hero-drop"><Icon name="drop" size={92} strokeWidth={1.2} /></div>
            <div className="float-card float-card-top"><span className="float-icon"><Icon name="shield" size={17} /></span><span><strong>Inventory overview</strong><small>Stock at a glance</small></span><span className="float-check">✓</span></div>
            <div className="float-card float-card-bottom"><span className="stock-pulse" /><span><strong>Expiry alert</strong><small>Review approaching dates</small></span><span className="mini-bars"><i /><i /><i /><i /><i /></span></div>
            <div className="visual-caption">A clearer view of every unit <span>✦</span></div>
          </div>
        </section>
        <section className="feature-strip" id="features">
          <div className="feature-intro"><span className="section-kicker">CORE FEATURES</span><h2>Everyday operations,<br />all in one place.</h2></div>
          <article className="feature-item"><span className="feature-symbol"><Icon name="drop" /></span><strong>Inventory Management</strong><p>Maintain a clear view of available units and low stock by blood group.</p></article>
          <article className="feature-item"><span className="feature-symbol amber"><Icon name="clock" /></span><strong>Expiry Alerts</strong><p>Review approaching expiry dates and plan stock rotation in time.</p></article>
          <article className="feature-item"><span className="feature-symbol green"><Icon name="inbox" /></span><strong>Emergency Requests</strong><p>Coordinate urgent hospital requests with a clear, trackable workflow.</p></article>
        </section>
        <section className="how-it-works">
          <div className="how-intro"><span className="section-kicker">A CLEARER WORKFLOW</span><h2>How It Works</h2><p>Four simple steps bring hospital requests and blood bank operations together.</p></div>
          <div className="workflow-steps">
            <article className="workflow-step"><span className="step-number">01</span><span className="step-icon"><Icon name="inbox" /></span><strong>Hospital raises request</strong><p>A hospital requester submits an operational blood request.</p></article>
            <span className="step-connector" aria-hidden="true">→</span>
            <article className="workflow-step"><span className="step-number">02</span><span className="step-icon"><Icon name="search" /></span><strong>Admin checks stock</strong><p>The blood bank admin reviews inventory availability.</p></article>
            <span className="step-connector" aria-hidden="true">→</span>
            <article className="workflow-step"><span className="step-number">03</span><span className="step-icon"><Icon name="shield" /></span><strong>Admin approves request</strong><p>The request is updated for operational coordination.</p></article>
            <span className="step-connector" aria-hidden="true">→</span>
            <article className="workflow-step"><span className="step-number">04</span><span className="step-icon"><Icon name="drop" /></span><strong>Blood is issued</strong><p>Authorized professionals verify and manage any issue.</p></article>
          </div>
        </section>
        <div className="landing-safety"><Icon name="shield" size={19} /><p><strong>Safety note</strong>Blood compatibility testing and transfusion are handled by authorized healthcare professionals.</p></div>
      </main>
      <footer className="landing-footer"><span>Smart Blood Bank Management System</span><span>This academic prototype supports inventory and request management. Blood screening, compatibility testing, and transfusion decisions must be handled by authorized healthcare professionals.</span></footer>
    </div>
  );
}
