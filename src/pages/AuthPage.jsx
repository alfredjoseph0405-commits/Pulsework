import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Brand } from "./LandingPage.jsx";
import { Button, Card, Input, Label } from "../components/ui.jsx";
import { useAuth } from "../auth/AuthContext.jsx";

export default function AuthPage({ mode }) {
  const isRegister = mode === "register";
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { login, register, sessionError } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    setNotice("");
    const form = new FormData(event.currentTarget);
    const name = form.get("name");
    const email = form.get("email");
    const password = form.get("password");
    if (isRegister && password !== form.get("confirmPassword")) {
      setNotice("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      if (isRegister) {
        const result = await register({ name, email, password });
        navigate("/login", {
          replace: true,
          state: { notice: result.message },
        });
        return;
      }
      await login({ email, password });
      const destination = location.state?.from;
      navigate(
        destination
          ? `${destination.pathname}${destination.search ?? ""}${destination.hash ?? ""}`
          : "/dashboard",
        { replace: true },
      );
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-orb auth-orb--one" />
      <div className="auth-orb auth-orb--two" />
      <div className="auth-content">
        <Brand />
        <Card className="auth-card">
          <div className="auth-heading">
            <span className="auth-icon">✳</span>
            <p className="section-kicker">
              {isRegister ? "START WITH A CLEAR HEAD" : "GOOD TO SEE YOU"}
            </p>
            <h1>{isRegister ? "Create your account" : "Welcome back"}</h1>
            <p>
              {isRegister
                ? "Make a little more room for meaningful work."
                : "Pick up where you left off."}
            </p>
          </div>
          <form className="auth-form" onSubmit={handleSubmit}>
            {location.state?.notice && !isRegister && (
              <p className="auth-notice auth-notice--success" role="status">
                {location.state.notice}
              </p>
            )}
            {sessionError && (
              <p className="auth-notice" role="alert">
                {sessionError}
              </p>
            )}
            {isRegister && (
              <div>
                <Label htmlFor="full-name">Full name</Label>
                <Input
                  id="full-name"
                  name="name"
                  autoComplete="name"
                  placeholder="Your name"
                  required
                />
              </div>
            )}
            <div>
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                required
              />
            </div>
            <div>
              <div className="auth-password-label">
                <Label htmlFor="password">Password</Label>
                {!isRegister && (
                  <a
                    href="mailto:support@pulseworks.ai?subject=Password%20reset"
                    className="text-teal-300 hover:text-teal-200"
                  >
                    Forgot password?
                  </a>
                )}
              </div>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                placeholder="At least 8 characters"
                minLength={8}
                required
              />
            </div>
            {isRegister && (
              <div>
                <Label htmlFor="confirm-password">Confirm password</Label>
                <Input
                  id="confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Enter your password again"
                  minLength={8}
                  required
                />
              </div>
            )}
            {notice && (
              <p className="auth-notice" role="alert">
                {notice}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting
                ? (isRegister ? "Creating account…" : "Logging in…")
                : (isRegister ? "Create account" : "Log in")}
              <span aria-hidden="true">→</span>
            </Button>
          </form>
          <p className="auth-switch">
            {isRegister ? "Already have an account?" : "New to PulseWorks?"}{" "}
            <Link to={isRegister ? "/login" : "/register"}>
              {isRegister ? "Log in" : "Create an account"}
            </Link>
          </p>
        </Card>
        <Link to="/" className="back-home">
          ← Back to home
        </Link>
      </div>
    </main>
  );
}
