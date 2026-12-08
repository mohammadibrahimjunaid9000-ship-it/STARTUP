# PYQ Practice & Mock Test Engine

Multi-exam Previous Year Questions (PYQ) & Mock Test platform for Indian competitive entrance exams (`TG_EAMCET`, `AP_EAMCET`, `JEE_MAIN`, `NEET`, and `JEE_ADVANCED`), backed by a live Supabase PostgreSQL database (`public.questions`).

## Repository Structure

```text
.
├── .gitignore
├── README.md
├── backend/                # FastAPI + Python (Supabase client & API)
│   ├── .env.example
│   ├── requirements.txt
│   └── app/
│       ├── __init__.py
│       ├── config.py
│       ├── db.py
│       └── main.py
└── frontend/               # Next.js (App Router) + TypeScript + Tailwind CSS
    ├── .env.example
    └── src/
        ├── app/
        │   ├── globals.css
        │   ├── layout.tsx
        │   └── page.tsx
        └── lib/
            └── api.ts
```

## Windows PowerShell Setup

### 1. Backend (`backend/`)

Open a PowerShell terminal in the repository root:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend\.env` and fill in your `SUPABASE_URL` and `SUPABASE_SERVICE_KEY`. Then start the FastAPI server:

```powershell
uvicorn app.main:app --reload --port 8000
```

Verify the live health endpoint at `http://localhost:8000/health`.

### 2. Frontend (`frontend/`)

Open a second PowerShell terminal in the repository root:

```powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000` in your browser to view the System Foundation Status dashboard.
