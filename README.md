# Driving School Management System (DriveFlow)

A team-based full-stack Driving School Management System.

## Repository Structure

- `frontend/` — React + Vite + TypeScript + Tailwind CSS + shadcn/ui PWA frontend (Office, Learner, Parent, Instructor, and Owner portals)
- `backend/` — FastAPI backend service and background worker
- `db/` — PostgreSQL schema, functions, views, seed scripts, and integrity checks
- `infra/` — Docker Compose and k6 load-testing configuration
- `docs/` — ER diagram and database schema documentation
- `Makefile` — Root orchestration commands for backend, database, and infrastructure

## Running the Frontend

```bash
cd frontend
npm install
npm run dev
```

Optional environment configuration: copy `frontend/.env.example` to `frontend/.env` to point `VITE_API_BASE_URL` at the FastAPI backend and toggle `VITE_USE_MOCK_API=false`.

### Frontend Verification Commands

```bash
cd frontend
npx tsc -b
npm run lint
npm run build
```

## Running Backend & Infrastructure

Use the root `Makefile` and `.env.example` for Docker Compose services:

```bash
make up
make seed
make logs
```
