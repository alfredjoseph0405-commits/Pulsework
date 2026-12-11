# PulseWorks-AI

PulseWorks-AI is a responsive team task workspace built with React, Vite,
Tailwind CSS, and shadcn-inspired reusable UI primitives. The workspace includes
a live system banner and a validated task form backed by an Express API and
MongoDB Atlas.

## Requirements

- Node.js 22.3 or newer
- A MongoDB Atlas cluster and database user

## Run locally

1. Install dependencies:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env`, replace the `MONGODB_URI` placeholders with
   your Atlas connection string, and add your Atlas database username/password.
   The API rejects local MongoDB connection strings. In Atlas, allow your
   development machine's IP in Network Access and grant the database user
   access to the application database. URL-encode special characters in the
   database username or password.
   Server-only integrations require these variables:

   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
   - `GEMINI_API_KEY`
   - `GEMINI_MODEL` (optional; defaults to `gemini-3.6-flash`)
   - `PINECONE_API_KEY`
   - `PINECONE_INDEX`

   In Pinecone, create a serverless index with **3072 dimensions** and the
   **cosine** metric. The application uses Gemini `gemini-embedding-001` vectors.
   Keep Gemini and Pinecone credentials server-side; never use `VITE_*` variables
   for provider secrets.
3. Start the API and Vite frontend in separate terminals:

   ```sh
   npm run dev:api
   npm run dev
   ```

   The frontend is served at `http://localhost:5173` and proxies `/api` requests
   to the Express API at `http://localhost:3001`.

## Features

- Responsive landing, login, and registration pages backed by MongoDB accounts.
- JWT authentication using short-lived, HttpOnly, SameSite cookies; logout
  revokes all sessions for that account.
- Team-scoped role-based access control for `admin`, `manager`, and `user`
  accounts. Admins manage members, roles, and all tasks; managers edit tasks;
  users see only tasks assigned to them and can update only task status.
- Socket.IO live task updates sent to team admins/managers and the task's
  assignee, with an in-app notification center for task and team changes.
- Structured JSON API request/error logs and persisted audit events for
  authentication, task changes, and team membership/role changes.
- Workspace dashboard with create, list, update, and delete task operations.
- React Hook Form and Zod validation for task title, description, assignee,
  priority, due date, and status.
- Express API with Helmet security headers, CORS allow-listing, and Mongoose
  persistence.
- API health endpoint at `/api/health`.
- Signed Cloudinary server upload endpoint at `POST /api/uploads`.
- Gemini assistant endpoint at `POST /api/ai/generate`.
- Team document library: authenticated users can upload PDFs and ask questions
  answered from relevant document passages indexed in Pinecone.

Authentication endpoints:

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `GET /api/documents`
- `POST /api/documents` (multipart field `file`, PDF up to 10 MB)
- `POST /api/documents/ask` with `{ "question": "..." }`

Documents are shared within their authorized team. Pinecone stores extracted
text chunks and vectors in a team-specific namespace with an additional tenant
metadata filter. MongoDB stores document listing metadata and the original PDF
so authenticated team members can view it in the dashboard. PDF downloads are
served only after checking the requesting user's team. PDF contents are sent to
Gemini for embeddings and answer generation and to Pinecone for vector search,
so only upload documents approved for those services. Documents uploaded before
PDF viewing was added must be re-uploaded to enable the viewer. Scanned/image-only
PDFs are not supported.

Set `JWT_SECRET` to a random secret of at least 32 characters before starting
the API. For example, generate one with
`node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.
The session cookie is HttpOnly and is never stored in browser local/session
storage. In production, serve the frontend and API from the same site so the
SameSite cookie policy can protect authenticated requests.
New registrations create accounts but do not grant workspace access. The login
screen explains that a team admin must add the registered account first.
Public registration cannot assign roles. Admins can add/remove members and
change roles in the dashboard.
Removing a member unlinks the account from the team, resets it to `user`, and
revokes its sessions; the account and its task history are not deleted.

The API creates a default `PulseWorks Team` and migrates existing accounts and
tasks into it the first time it starts after this update. For a completely new
database, register your intended first admin, then use MongoDB Compass or
`mongosh` to find the team id and assign it to that account:

```js
db.teams.findOne({ slug: "pulseworks" }, { _id: 1 })
db.users.updateOne(
  { email: "admin@example.com" },
  { $set: { role: "admin", teamId: ObjectId("<team-id-from-query>") } }
)
```

Log in as that account, and add other registered users from **Manage team
members** on the dashboard. Existing databases have their legacy users and
tasks attached to the default team during the first API startup after upgrade.

Task endpoints (all require team membership; creation/deletion are admin-only,
full edits are manager/admin-only, and users may patch only `status`):

- `GET /api/tasks`
- `POST /api/tasks`
- `PATCH /api/tasks/:id`
- `DELETE /api/tasks/:id`
- `GET /api/admin/users` (admin role only)
- `PATCH /api/admin/users/:id/role` (admin role only; revokes that user's sessions)

Role permissions:

| Role | Task access | User management |
| --- | --- | --- |
| `user` | View only assigned tasks; update their status (`Not started`, `In Progress`, or `Completed`) | None |
| `manager` | View and edit all task details; cannot create or delete tasks | None |
| `admin` | Create, view, edit, and delete all team tasks | Add/remove registered members, list accounts, assign roles |

Admin team-management endpoints:

- `GET /api/admin/users`
- `GET /api/admin/audit-logs` (admin only; most recent 100 team events)
- `POST /api/admin/team/members` with `{ "email": "...", "role": "user" }`
- `PATCH /api/admin/users/:id/role` with `{ "role": "manager" }`
- `DELETE /api/admin/team/members/:id` (removes membership, not the account)

Admins assign tasks to active team members in the task form. Socket.IO runs
alongside the API on the same port, in `server/realtime.js`. Connections use
the same HttpOnly JWT cookie as the API; managers/admins receive team task
events, while users receive events only for tasks assigned to their account.
Live task changes update the dashboard without a reload. The notification
center shows recent task activity for authorized team members and membership
changes for admins; notifications are held in the current page session.

API request and error logs are emitted as JSON to the API process stdout/stderr.
They include request ID, method, path, status, duration, and authenticated actor
metadata, but do not include request bodies, passwords, cookies, or query
strings. Persisted audit events are stored in MongoDB for up to one year; team
admins can review the latest 100 events in the dashboard's **Audit log** panel.

## Testing

Jest discovers the `server/test/*.test.js` files and runs their `test(...)`
cases. Unit tests use assertions such as `expect(value).toBe(...)`; Supertest
sends HTTP requests directly to the Express app without opening a network port.
The API tests do not connect to MongoDB.

```sh
npm test
npm run test:watch
npm run test:coverage
```

To add an API test, import `request` from `supertest` and `app` from
`server/index.js`, then write a Jest test such as:

```js
import { expect, test } from "@jest/globals";
import request from "supertest";
import { app } from "../index.js";

test("tasks require authentication", async () => {
  const response = await request(app).get("/api/tasks");
  expect(response.status).toBe(401);
});
```

The test demonstrates that task APIs require authentication, without needing a
database connection. Do not point automated tests at production data.

GitHub Actions runs the tests and production frontend build on pushes and pull
requests targeting `main`. It also scans dependencies with Snyk and fails on
high-severity or critical findings. Add a repository Actions secret named
`SNYK_TOKEN` with a Snyk API token to enable scans; Snyk is skipped for
pull requests from forks, where repository secrets are unavailable.

Changing the Atlas URI does not copy data out of an existing local MongoDB
database. Import existing data into Atlas separately before switching if you
need to keep those records.

Run a production frontend build with `npm run build`.
