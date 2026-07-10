# GradeMatrix

Student Performance & Study Group Analyzer — a full-stack web app for class-level academic analytics.

**Author:** Rishi

## Overview

GradeMatrix ingests student records (Math, Science, English marks and attendance) and provides:

- Statistical summaries (mean, median, standard deviation, correlation)
- Pass and grade probability estimates
- Study buddy pairings and group recommendations via cosine similarity
- Interactive dashboard with export to JSON and CSV

## Stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript, Bootstrap 5 |
| Backend | FastAPI, Python 3 |
| Data | SQLite, pandas, NumPy, scikit-learn |

## Run locally

```bash
cd app/backend
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8001

            or

cd C:\Users\rishi\Desktop\RishiProject\RishiProject\app\backend
..\..\..\.venv\Scripts\python.exe -m pip install fastapi==0.110.1 uvicorn==0.25.0 pandas numpy scikit-learn python-multipart
..\..\..\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001

```

Open [http://127.0.0.1:8001](http://127.0.0.1:8001) in your browser.

To generate the assignment's sample CSV:

```bash
cd app/backend
python generate_student_data.py
```

## Project structure

```
app/
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   └── tests/
└── frontend/
    ├── index.html
    ├── styles.css
    └── app.js
```

## API endpoints

| Method | Route | Description |
|---|---|---|
| GET | `/api/datasets` | List datasets |
| POST | `/api/datasets/demo` | Generate sample data |
| POST | `/api/datasets/upload` | Upload CSV |
| DELETE | `/api/datasets/{id}` | Delete dataset |
| GET | `/api/datasets/{id}` | Dataset overview |
| GET | `/api/datasets/{id}/stats` | Statistics |
| GET | `/api/datasets/{id}/probabilities` | Probabilities |
| GET | `/api/datasets/{id}/similarity` | Similarity scores |
| GET | `/api/datasets/{id}/groups` | Study groups |
| GET | `/api/datasets/{id}/students/{sid}` | Student profile |
| GET | `/api/datasets/{id}/export` | Full JSON report |
| GET | `/api/datasets/{id}/export/csv` | CSV export |
