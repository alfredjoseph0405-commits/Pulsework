import { Link } from "react-router-dom";
import { Button } from "../components/ui.jsx";
import { useAuth } from "../auth/AuthContext.jsx";
import LogoutButton from "../components/LogoutButton.jsx";

const features = [
  {
    number: "01",
    title: "Work in sync",
    description:
      "Give every project a clear owner, deadline, and next step your team can trust.",
  },
  {
    number: "02",
    title: "See what matters",
    description:
      "Understand priorities and progress at a glance, without another status meeting.",
  },
  {
    number: "03",
    title: "Keep momentum",
    description:
      "Turn a busy queue into focused work with a calm, considered workspace.",
  },
];

function Brand({ light = false }) {
  return (
    <Link
      className={`brand ${light ? "brand--light" : ""}`}
      to="/"
      aria-label="PulseWorks-AI home"
    >
      <span className="brand-mark" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span>
        pulseworks<span className="brand-suffix">.ai</span>
      </span>
    </Link>
  );
}

export { Brand };

export default function LandingPage() {
  const { user } = useAuth();
  return (
    <div className="landing-page">
      <header className="site-nav">
        <div className="site-nav__inner">
          <Brand />
          <nav className="site-nav__links" aria-label="Main navigation">
            <a href="#features">Features</a>
            <a href="#about">About</a>
          </nav>
          <div className="site-nav__actions">
            {user ? (
              <>
                <Link to="/dashboard" className="nav-login">Workspace</Link>
                <LogoutButton className="nav-logout" />
              </>
            ) : (
              <>
                <Link to="/login" className="nav-login">Log in</Link>
                <Button as={Link} to="/register" className="nav-cta">Get started</Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="hero-section" id="about">
          <div className="hero-copy">
            <div className="hero-kicker">
              <span className="pulse-dot" />
              A clearer way to move work forward
            </div>
            <h1>
              Make room for
              <br />
              <span>meaningful work.</span>
            </h1>
            <p className="hero-description">
              PulseWorks brings your team, tasks, and priorities into one
              focused workspace—so good work keeps moving.
            </p>
            <div className="hero-actions">
              <Button as={Link} to="/dashboard" className="hero-primary">
                Open your workspace <span aria-hidden="true">↗</span>
              </Button>
              <Link to="/register" className="hero-secondary">
                Create a free account <span aria-hidden="true">→</span>
              </Link>
            </div>
            <div className="hero-proof">
              <div className="avatar-stack" aria-hidden="true">
                <span>J</span>
                <span>A</span>
                <span>M</span>
                <span>+</span>
              </div>
              <p>
                <strong>Teams that care about focus</strong>
                <span>start here.</span>
              </p>
            </div>
          </div>

          <div className="hero-visual" aria-label="Workspace preview">
            <div className="visual-glow" />
            <div className="preview-window">
              <div className="preview-topbar">
                <div className="window-dots">
                  <i />
                  <i />
                  <i />
                </div>
                <span>pulseworks.ai / workspace</span>
                <span className="preview-menu">•••</span>
              </div>
              <div className="preview-content">
                <div className="preview-heading">
                  <div>
                    <span className="preview-eyebrow">MONDAY, OCTOBER 21</span>
                    <h2>Good morning, team <span>✳</span></h2>
                  </div>
                  <span className="preview-add">＋ New task</span>
                </div>
                <div className="preview-metrics">
                  <div>
                    <span>Active tasks</span>
                    <strong>24</strong>
                    <small>↑ 12% this week</small>
                  </div>
                  <div>
                    <span>Completed</span>
                    <strong>18</strong>
                    <small>On track</small>
                  </div>
                  <div>
                    <span>Team focus</span>
                    <strong>86%</strong>
                    <small>Looking good</small>
                  </div>
                </div>
                <div className="preview-task-head">
                  <span>YOUR PRIORITIES</span>
                  <span>View all ↗</span>
                </div>
                <div className="preview-task">
                  <span className="task-check task-check--done">✓</span>
                  <span className="preview-task-title">
                    Refine the Q4 product story
                    <small>Brand refresh · Today</small>
                  </span>
                  <span className="mini-avatar mini-avatar--lilac">J</span>
                  <span className="priority-pill priority-pill--high">
                    High
                  </span>
                </div>
                <div className="preview-task">
                  <span className="task-check" />
                  <span className="preview-task-title">
                    Customer interview synthesis
                    <small>Research · Tomorrow</small>
                  </span>
                  <span className="mini-avatar mini-avatar--peach">A</span>
                  <span className="priority-pill priority-pill--medium">
                    Medium
                  </span>
                </div>
                <div className="preview-task preview-task--last">
                  <span className="task-check" />
                  <span className="preview-task-title">
                    Review launch checklist
                    <small>Product · Oct 25</small>
                  </span>
                  <span className="mini-avatar mini-avatar--mint">M</span>
                  <span className="priority-pill priority-pill--low">Low</span>
                </div>
              </div>
            </div>
            <div className="floating-note">
              <span>✦</span>
              <div>
                <strong>One less thing to worry about</strong>
                <small>Your team is right on track</small>
              </div>
              <span className="note-check">✓</span>
            </div>
          </div>
        </section>

        <section className="feature-section" id="features">
          <div className="section-heading">
            <p className="section-kicker">LESS BUSYWORK. MORE GOOD WORK.</p>
            <h2>A little more flow in every day.</h2>
            <p>
              The thoughtful tools your team needs to stay aligned and do its
              best work.
            </p>
          </div>
          <div className="feature-grid">
            {features.map((feature) => (
              <article className="feature-card" key={feature.number}>
                <span>{feature.number}</span>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <Brand light />
        <span>Make good work happen.</span>
        <span>© {new Date().getFullYear()} PulseWorks-AI</span>
      </footer>
    </div>
  );
}
