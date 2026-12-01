import { useEffect, useState } from "react";

const statusMessages = {
  operational: "All systems operational",
  degraded: "Some services are experiencing issues",
  maintenance: "Scheduled maintenance in progress",
};

export default function SystemBanner({
  appName = "PulseWorks-AI",
  environment = "development",
  status = "operational",
}) {
  const [now, setNow] = useState(() => new Date());
  const knownStatus = Object.hasOwn(statusMessages, status)
    ? status
    : "unknown";
  const message = statusMessages[knownStatus] ?? "System status unavailable";

  useEffect(() => {
    const timerId = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timerId);
  }, []);

  return (
    <header
      className={`system-banner system-banner--${knownStatus}`}
      role="status"
      aria-live="polite"
    >
      <div className="system-banner__identity">
        <span className="system-banner__app-name">{appName}</span>
        <span className="system-banner__environment">{environment}</span>
      </div>

      <div className="system-banner__health">
        <span className="system-banner__indicator" aria-hidden="true" />
        <span>{message}</span>
      </div>

      <time className="system-banner__time" dateTime={now.toISOString()}>
        {new Intl.DateTimeFormat(undefined, {
          dateStyle: "medium",
          timeStyle: "medium",
        }).format(now)}
      </time>
    </header>
  );
}
