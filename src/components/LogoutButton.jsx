import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { Button } from "./ui.jsx";

export default function LogoutButton({ className = "" }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleLogout() {
    setBusy(true);
    setError("");
    try {
      await logout();
      navigate("/", { replace: true });
    } catch (logoutError) {
      setError(logoutError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="logout-control">
      <Button
        type="button"
        variant="ghost"
        className={`logout-button ${className}`}
        onClick={handleLogout}
        disabled={busy}
      >
        {busy ? "Logging out…" : "Log out"}
      </Button>
      {error && <span className="logout-error" role="alert">{error}</span>}
    </div>
  );
}
