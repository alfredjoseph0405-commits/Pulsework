import { useState } from "react";
import SystemBanner from "./components/SystemBanner.jsx";

const statuses = ["operational", "degraded", "maintenance"];

export default function App() {
  const [status, setStatus] = useState("operational");

  function handleStatusChange(event) {
    setStatus(event.target.value);
  }

  return (
    <main className="app-shell">
      <SystemBanner
        appName="PulseWorks-AI"
        environment={import.meta.env.MODE}
        status={status}
      />

      <section className="dashboard" aria-labelledby="dashboard-title">
        <p className="eyebrow">SYSTEM OVERVIEW</p>
        <h1 id="dashboard-title">PulseWorks-AI</h1>
        <p className="dashboard__description">
          Monitor your application environment and system health.
        </p>

        <label className="status-control" htmlFor="system-status">
          Preview system status
          <select
            id="system-status"
            value={status}
            onChange={handleStatusChange}
          >
            {statuses.map((value) => (
              <option key={value} value={value}>
                {value[0].toUpperCase() + value.slice(1)}
              </option>
            ))}
          </select>
        </label>
      </section>
    </main>
  );
}
