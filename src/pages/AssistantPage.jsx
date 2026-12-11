import { useState } from "react";
import { Link } from "react-router-dom";
import SystemBanner from "../components/SystemBanner.jsx";
import { Button, Card, Label } from "../components/ui.jsx";
import { aiApi } from "../lib/api.js";
import { useAuth } from "../auth/AuthContext.jsx";
import LogoutButton from "../components/LogoutButton.jsx";

const MAX_PROMPT_LENGTH = 10_000;

export default function AssistantPage() {
  const { user } = useAuth();
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setResponse("");
    if (!prompt.trim()) {
      setError("Enter a prompt before generating a response.");
      return;
    }

    setLoading(true);
    try {
      const result = await aiApi.generate(prompt);
      setResponse(result.response);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="dashboard-layout">
      <aside className="dashboard-sidebar">
        <Link to="/" className="brand dashboard-brand">
          <span className="brand-mark" aria-hidden="true">
            <span /><span /><span />
          </span>
          <span>pulseworks<span className="brand-suffix">.ai</span></span>
        </Link>
        <p className="sidebar-label">WORKSPACE</p>
        <nav className="sidebar-nav" aria-label="Workspace navigation">
          <Link className="sidebar-link" to="/dashboard"><span>◫</span> Overview</Link>
          <Link className="sidebar-link" to="/dashboard#tasks"><span>☷</span> My tasks</Link>
          <Link className="sidebar-link sidebar-link--active" to="/assistant"><span>✦</span> AI assistant</Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-profile">
            <span className="profile-avatar">
              {user.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
            </span>
            <span><strong>{user.name}</strong><small>{user.role}</small></span>
          </div>
          <LogoutButton />
          <Link to="/dashboard" className="sidebar-home">← Return to workspace</Link>
        </div>
      </aside>

      <main className="dashboard-main">
        <SystemBanner appName="PulseWorks-AI" environment={import.meta.env.MODE} status={error ? "degraded" : "operational"} />
        <div className="dashboard-content">
          <div className="dashboard-welcome">
            <div>
              <p className="section-kicker">GEMINI ASSISTANT</p>
              <h1>Turn ideas into next steps <span>✦</span></h1>
              <p>Ask for task ideas, summaries, planning help, or project guidance.</p>
            </div>
          </div>

          {error && <div className="notice notice--error" role="alert">{error}</div>}

          <section className="assistant-grid" aria-label="AI assistant">
            <Card className="assistant-form-card">
              <div className="card-heading">
                <div>
                  <p className="section-kicker">CREATE A PROMPT</p>
                  <h2>Ask Gemini</h2>
                </div>
              </div>
              <form className="assistant-form" onSubmit={handleSubmit} noValidate>
                <div className="form-field">
                  <Label htmlFor="assistant-prompt">Prompt</Label>
                  <textarea
                    id="assistant-prompt"
                    className="form-control form-control--textarea assistant-textarea"
                    value={prompt}
                    onChange={(event) => setPrompt(event.target.value)}
                    maxLength={MAX_PROMPT_LENGTH}
                    placeholder="Describe what you want help with..."
                    aria-describedby="prompt-count assistant-error"
                    aria-invalid={Boolean(error)}
                  />
                  <div className="prompt-count-row">
                    <span id="assistant-error" />
                    <span id="prompt-count">{prompt.length.toLocaleString()} / {MAX_PROMPT_LENGTH.toLocaleString()}</span>
                  </div>
                </div>
                <div className="form-actions">
                  <Button type="submit" disabled={loading}>
                    {loading ? "Generating..." : "Generate response"}
                  </Button>
                </div>
              </form>
            </Card>

            <Card className="assistant-response-card" aria-live="polite">
              <div className="card-heading">
                <div>
                  <p className="section-kicker">RESULT</p>
                  <h2>Response</h2>
                </div>
              </div>
              {loading ? (
                <div className="empty-state">Gemini is generating a response…</div>
              ) : response ? (
                <div className="assistant-response">{response}</div>
              ) : (
                <div className="empty-state">
                  <span className="empty-icon">✦</span>
                  <p>Your response will appear here.</p>
                </div>
              )}
            </Card>
          </section>
        </div>
      </main>
    </div>
  );
}
