# PulseWorks-AI

PulseWorks-AI is a responsive team task workspace built with React, Vite,
Tailwind CSS, and shadcn-inspired reusable UI primitives. The workspace includes
a live system banner and a validated task form backed by an Express API and
local MongoDB.

## Requirements

- Node.js 20 or newer
- MongoDB running locally (default URI:
  `mongodb://127.0.0.1:27017/pulseworks_ai`)

## Run locally

1. Install dependencies:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env` and adjust the MongoDB URI if needed.
   Server-only integrations require these variables:

   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
   - `GEMINI_API_KEY`
   - `GEMINI_MODEL` (optional; defaults to `gemini-3.6-flash`)

   Never add Gemini or Cloudinary secrets to `VITE_*` variables.
3. Start the API and Vite frontend in separate terminals:

   ```sh
   npm run dev:api
   npm run dev
   ```

   The frontend is served at `http://localhost:5173` and proxies `/api` requests
   to the Express API at `http://localhost:3001`.

## Features

- Responsive landing, login, and registration pages. Authentication is a UI
  preview only; no account or password data is sent to the server.
- Workspace dashboard with create, list, update, and delete task operations.
- React Hook Form and Zod validation for task title, description, assignee,
  priority, due date, and status.
- Express API with Helmet security headers, CORS allow-listing, and Mongoose
  persistence.
- API health endpoint at `/api/health`.
- Signed Cloudinary server upload endpoint at `POST /api/uploads`.
- Gemini assistant endpoint at `POST /api/ai/generate`.

Task endpoints:

- `GET /api/tasks`
- `POST /api/tasks`
- `PATCH /api/tasks/:id`
- `DELETE /api/tasks/:id`

Run a production frontend build with `npm run build`.
