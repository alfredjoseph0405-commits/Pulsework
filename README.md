# PulseWorks-AI

A small React dashboard with a reusable system banner showing the application
name, build environment, current status, and live date/time.

## Run locally

```sh
npm install
npm run dev
```

Use the status selector to preview the operational, degraded, and maintenance
banner states. The banner component can also be reused by importing
`SystemBanner` from `src/components/SystemBanner.jsx`.
