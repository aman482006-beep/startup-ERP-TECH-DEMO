# Fernhill School

A full-stack AI school management system built with the MERN stack (MongoDB, Express, React, Node.js). Features include student/teacher management, attendance tracking, assignments and marks, report cards with AI-powered comment streaming (SSE), notices, events, and a timetable.

## Quick Start

```bash
# Install dependencies
cd backend && npm install
cd ../frontend/school-app && npm install
cd ../.. && npm install

# Start MongoDB (local, no install needed) — in one terminal
npm run db

# Seed the database — in another terminal
npm run seed

# Start backend (port 4000) — in another terminal
npm run dev:api

# Start frontend (port 5174) — in another terminal
npm run dev:app
```

Or run everything at once:

```bash
npm run db     # terminal 1: local MongoDB
npm run seed   # terminal 2: fill database
npm run dev    # terminal 3: backend + frontend together
```

Open **http://localhost:5174** — demo password: `fernhill-demo`

| Role | Email |
|------|-------|
| Admin | `admin@fernhill.test` |
| Teacher | `daniel.cole@fernhill.test` |
| Student | `emma.wilson@fernhill.test` |

## Features

- **Admin**: Dashboard with attendance gauge, student/teacher CRUD, timetable management, class reports, notices
- **Teacher**: Today view, attendance (tap desks to mark), assignments + mark sheet, report card writing with AI
- **Student**: My Week (timetable + assignments), assignment hand-in, report card view/print

## AI Comment Streaming

Report comments stream word-by-word via Server-Sent Events (`POST /api/reports/:id/write`). Without a `GEMINI_API_KEY`, a built-in deterministic writer generates comments from student facts. With a key, Gemini generates them.

## Stack

- **Frontend**: React 19, Vite, TanStack React Query, React Router, Tailwind CSS
- **Backend**: Node.js 22+, Express 5, Mongoose 9, Zod, JWT (httpOnly cookies), bcryptjs
- **Database**: MongoDB (local via mongodb-memory-server)
- **AI**: Google Gemini (optional, fallback to built-in writer)

## Environment

Copy `backend/.env.example` to `backend/.env`:

```
PORT=4000
MONGODB_URI=mongodb://127.0.0.1:27017/school
JWT_SECRET=change-me-to-a-long-random-string
GEMINI_API_KEY=
GEMINI_MODELS=gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.8-flash
```
