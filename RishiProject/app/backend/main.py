from __future__ import annotations

import csv
import io
import os
import sqlite3
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi.responses import Response

import numpy as np
import pandas as pd
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sklearn.metrics.pairwise import cosine_similarity

ROOT_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = ROOT_DIR.parent / "frontend"
DB_PATH = ROOT_DIR / "grade_matrix.db"

SUBJECTS = ["Math", "Science", "English"]
DEFAULT_PASS = 40
DEFAULT_A = 85

app = FastAPI(title="GradeMatrix HTML")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS datasets (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                created_at TEXT NOT NULL,
                student_count INTEGER NOT NULL,
                subjects TEXT NOT NULL,
                pass_threshold INTEGER NOT NULL DEFAULT 40,
                a_threshold INTEGER NOT NULL DEFAULT 85
            );
            CREATE TABLE IF NOT EXISTS students (
                id TEXT PRIMARY KEY,
                dataset_id TEXT NOT NULL,
                row_index INTEGER NOT NULL,
                name TEXT NOT NULL,
                math REAL NOT NULL,
                science REAL NOT NULL,
                english REAL NOT NULL,
                attendance REAL NOT NULL
            );
            """
        )
        conn.commit()


init_db()


def _clean_df(df: pd.DataFrame, imputation: str = "mean") -> pd.DataFrame:
    aliases = {
        "name": "Name",
        "student_name": "Name",
        "student name": "Name",
        "math": "Math",
        "math_score": "Math",
        "maths": "Math",
        "science": "Science",
        "science_score": "Science",
        "english": "English",
        "english_score": "English",
        "attendance": "Attendance",
        "attendance_pct": "Attendance",
        "attendance %": "Attendance",
        "attendance_percent": "Attendance",
    }
    col_map = {c.lower().strip(): c for c in df.columns}
    rename = {}
    for low, target in aliases.items():
        if low in col_map and col_map[low] not in rename.values():
            rename[col_map[low]] = target
    df = df.rename(columns=rename)

    required = ["Name"] + SUBJECTS + ["Attendance"]
    missing = [col for col in required if col not in df.columns]
    if missing:
        raise HTTPException(400, f"Missing required columns: {', '.join(missing)}")

    for col in SUBJECTS + ["Attendance"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    for col in SUBJECTS + ["Attendance"]:
        if df[col].isna().any():
            val = df[col].median() if imputation == "median" else df[col].mean()
            df[col] = df[col].fillna(val)

    for col in SUBJECTS + ["Attendance"]:
        df[col] = df[col].clip(0, 100).round(2)

    df["Name"] = df["Name"].astype(str).str.strip()
    return df[required].reset_index(drop=True)


def _synthetic_dataset(n: int) -> pd.DataFrame:
    first_names = ["Aarav", "Diya", "Ishaan", "Meera", "Rohan", "Sara", "Kabir", "Ananya", "Vihaan", "Riya"]
    last_names = ["Sharma", "Patel", "Kumar", "Singh", "Verma", "Iyer", "Rao", "Menon", "Kapoor", "Gupta"]
    rng = np.random.default_rng(42)
    picked_first = rng.choice(first_names, size=n, replace=True)
    picked_last = rng.choice(last_names, size=n, replace=True)
    names = [f"{f} {l}" for f, l in zip(picked_first, picked_last)]

    math = np.clip(rng.normal(68, 15, n), 5, 100)
    science = np.clip(rng.normal(65, 17, n) + (math - 68) * 0.3, 5, 100)
    english = np.clip(rng.normal(72, 12, n), 10, 100)
    attendance = np.clip(rng.normal(82, 10, n) + (math - 68) * 0.15, 40, 100)

    for arr in (math, science, english, attendance):
        idxs = rng.choice(n, size=max(1, n // 20), replace=False)
        arr[idxs] = np.nan

    return pd.DataFrame({
        "Name": names,
        "Math": math,
        "Science": science,
        "English": english,
        "Attendance": attendance,
    })


def _persist_dataset(df: pd.DataFrame, name: str) -> Dict[str, Any]:
    ds_id = str(uuid.uuid4())
    created_at = pd.Timestamp.utcnow().isoformat()
    meta = {
        "id": ds_id,
        "name": name,
        "created_at": created_at,
        "student_count": int(len(df)),
        "subjects": SUBJECTS,
        "pass_threshold": DEFAULT_PASS,
        "a_threshold": DEFAULT_A,
    }
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO datasets (id, name, created_at, student_count, subjects, pass_threshold, a_threshold) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (ds_id, name, created_at, len(df), ",".join(SUBJECTS), DEFAULT_PASS, DEFAULT_A),
        )
        for idx, row in df.iterrows():
            conn.execute(
                "INSERT INTO students (id, dataset_id, row_index, name, math, science, english, attendance) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    str(uuid.uuid4()),
                    ds_id,
                    int(idx),
                    row["Name"],
                    float(row["Math"]),
                    float(row["Science"]),
                    float(row["English"]),
                    float(row["Attendance"]),
                ),
            )
        conn.commit()
    return meta


def _load_dataset(dataset_id: str) -> Dict[str, Any]:
    with get_conn() as conn:
        meta_row = conn.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
        if not meta_row:
            raise HTTPException(404, "Dataset not found")
        rows = conn.execute(
            "SELECT * FROM students WHERE dataset_id = ? ORDER BY row_index ASC",
            (dataset_id,),
        ).fetchall()
    if not rows:
        raise HTTPException(404, "Dataset has no students")
    meta = {
        "id": meta_row["id"],
        "name": meta_row["name"],
        "created_at": meta_row["created_at"],
        "student_count": meta_row["student_count"],
        "subjects": [s.strip() for s in meta_row["subjects"].split(",") if s.strip()],
        "pass_threshold": meta_row["pass_threshold"],
        "a_threshold": meta_row["a_threshold"],
    }
    return {"meta": meta, "rows": [dict(r) for r in rows]}


@app.get("/")
async def index() -> FileResponse:
    return FileResponse(FRONTEND_DIR / "index.html")


@app.get("/api/")
async def health() -> Dict[str, str]:
    return {"message": "Student Performance Analyzer API"}


@app.get("/api/datasets")
async def list_datasets() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM datasets ORDER BY created_at DESC").fetchall()
    return [
        {
            "id": r["id"],
            "name": r["name"],
            "created_at": r["created_at"],
            "student_count": r["student_count"],
            "subjects": [s.strip() for s in r["subjects"].split(",") if s.strip()],
            "pass_threshold": r["pass_threshold"],
            "a_threshold": r["a_threshold"],
        }
        for r in rows
    ]


@app.post("/api/datasets/demo")
async def create_demo(n_students: int = Form(30), imputation_strategy: str = Form("mean"), name: Optional[str] = Form(None)) -> Dict[str, Any]:
    df_raw = _synthetic_dataset(max(5, min(n_students, 150)))
    df = _clean_df(df_raw, imputation_strategy)
    display_name = name or f"Demo Class ({len(df)})"
    return _persist_dataset(df, display_name)


@app.post("/api/datasets/upload")
async def upload_csv(file: UploadFile = File(...), imputation_strategy: str = Form("mean"), name: Optional[str] = Form(None)) -> Dict[str, Any]:
    content = await file.read()
    try:
        df_raw = pd.read_csv(io.BytesIO(content))
    except Exception as exc:
        raise HTTPException(400, f"Could not parse CSV: {exc}")
    df = _clean_df(df_raw, imputation_strategy)
    display_name = name or (file.filename or "Uploaded Class").rsplit(".", 1)[0]
    return _persist_dataset(df, display_name)


@app.delete("/api/datasets/{dataset_id}")
async def delete_dataset(dataset_id: str) -> Dict[str, bool]:
    with get_conn() as conn:
        result = conn.execute("DELETE FROM students WHERE dataset_id = ?", (dataset_id,))
        conn.execute("DELETE FROM datasets WHERE id = ?", (dataset_id,))
        conn.commit()
    return {"ok": result.rowcount >= 0}


@app.get("/api/datasets/{dataset_id}")
async def get_dataset(dataset_id: str) -> Dict[str, Any]:
    data = _load_dataset(dataset_id)
    students = []
    for r in data["rows"]:
        average = round((r["math"] + r["science"] + r["english"]) / 3, 2)
        students.append(
            {
                "id": r["id"],
                "name": r["name"],
                "Math": r["math"],
                "Science": r["science"],
                "English": r["english"],
                "Attendance": r["attendance"],
                "average": average,
            }
        )
    students.sort(key=lambda item: -item["average"])
    return {"meta": data["meta"], "students": students}


@app.get("/api/datasets/{dataset_id}/stats")
async def stats(dataset_id: str) -> Dict[str, Any]:
    data = _load_dataset(dataset_id)
    rows = data["rows"]
    df = pd.DataFrame(rows)
    df = df.rename(columns={"math": "Math", "science": "Science", "english": "English", "attendance": "Attendance", "name": "Name"})
    per_subject = {}
    for subject in SUBJECTS + ["Attendance"]:
        values = df[subject]
        per_subject[subject] = {
            "mean": round(float(values.mean()), 2),
            "median": round(float(values.median()), 2),
            "std": round(float(values.std(ddof=0)), 2),
            "min": round(float(values.min()), 2),
            "max": round(float(values.max()), 2),
        }

    df["Average"] = df[SUBJECTS].mean(axis=1).round(2)
    attendance_overall_correlation = round(float(df["Attendance"].corr(df["Average"])), 3)
    ranked = df.sort_values("Average", ascending=False)
    top = ranked.head(5)[["Name", "Average"] + SUBJECTS].to_dict("records")
    bottom = ranked.tail(5)[["Name", "Average"] + SUBJECTS].to_dict("records")

    cols = SUBJECTS + ["Attendance"]
    corr = df[cols].corr().round(3)
    corr_matrix = {c: corr[c].to_dict() for c in cols}

    hist = {}
    edges = list(range(0, 101, 10))
    for subject in SUBJECTS:
        counts, _ = np.histogram(df[subject].values, bins=edges)
        hist[subject] = [{"range": f"{edges[i]}-{edges[i + 1]}", "count": int(counts[i])} for i in range(len(counts))]

    return {
        "per_subject": per_subject,
        "class_average": round(float(df["Average"].mean()), 2),
        "top_performers": top,
        "bottom_performers": bottom,
        "correlation": corr_matrix,
        "attendance_overall_correlation": attendance_overall_correlation,
        "histogram": hist,
    }


@app.get("/api/datasets/{dataset_id}/probabilities")
async def probabilities(dataset_id: str) -> Dict[str, Any]:
    data = _load_dataset(dataset_id)
    rows = data["rows"]
    df = pd.DataFrame(rows)
    df = df.rename(columns={"math": "Math", "science": "Science", "english": "English", "attendance": "Attendance"})
    meta = data["meta"]
    p_thr = meta.get("pass_threshold", DEFAULT_PASS)
    a_thr = meta.get("a_threshold", DEFAULT_A)
    n = len(df)

    per_subject = {}
    for subject in SUBJECTS:
        pass_count = int((df[subject] >= p_thr).sum())
        a_count = int((df[subject] >= a_thr).sum())
        above_80 = int((df[subject] > 80).sum())
        per_subject[subject] = {
            "pass_prob": round(pass_count / n, 4),
            "a_prob": round(a_count / n, 4),
            "above_80_prob": round(above_80 / n, 4),
            "pass_count": pass_count,
            "a_count": a_count,
            "above_80_count": above_80,
        }

    all_pass_mask = (df[SUBJECTS] >= p_thr).all(axis=1)
    pass_all_count = int(all_pass_mask.sum())
    df2 = df.copy()
    df2["PassAll"] = all_pass_mask.values
    attendance_breakdown = []
    for bucket, group in df2.assign(Bucket=pd.cut(df2["Attendance"], bins=[0, 60, 75, 90, 100], labels=["<60%", "60-75%", "75-90%", "90-100%"], include_lowest=True)).groupby("Bucket", observed=True):
        attendance_breakdown.append({
            "bucket": str(bucket),
            "count": int(len(group)),
            "pass_all_prob": round(float(group["PassAll"].mean()), 4),
            "avg_score": round(float(group[SUBJECTS].values.mean()), 2),
        })

    return {
        "thresholds": {"pass": p_thr, "a": a_thr},
        "per_subject": per_subject,
        "pass_all_prob": round(pass_all_count / n, 4),
        "pass_all_count": pass_all_count,
        "total": n,
        "attendance_breakdown": attendance_breakdown,
    }


def _similarity_matrix(df: pd.DataFrame, mode: str):
    vectors = df[SUBJECTS].values.astype(float)
    sim = cosine_similarity(vectors)
    if mode == "complementary":
        comp = 1.0 - sim
        max_v = comp.max() if comp.max() > 0 else 1
        comp = comp / max_v
        return sim, comp
    return sim, sim


@app.get("/api/datasets/{dataset_id}/similarity")
async def similarity(dataset_id: str, mode: str = "similar", top_n: int = 3) -> Dict[str, Any]:
    data = _load_dataset(dataset_id)
    rows = data["rows"]
    df = pd.DataFrame(rows)
    df = df.rename(columns={"math": "Math", "science": "Science", "english": "English"})
    sim_raw, score = _similarity_matrix(df, mode)
    n = len(df)
    top_n = max(1, min(top_n, n - 1))

    students = []
    for i in range(n):
        s = score[i].copy()
        s[i] = -np.inf
        top_idx = np.argsort(-s)[:top_n]
        buddies = [
            {
                "student_id": rows[int(j)]["id"],
                "name": rows[int(j)]["name"],
                "score": round(float(score[i][int(j)]), 4),
                "cosine": round(float(sim_raw[i][int(j)]), 4),
            }
            for j in top_idx
        ]
        students.append({"student_id": rows[i]["id"], "name": rows[i]["name"], "buddies": buddies})

    matrix = [[round(float(x), 4) for x in row] for row in score]
    labels = [r["name"] for r in rows]
    ids = [r["id"] for r in rows]
    return {"mode": mode, "labels": labels, "ids": ids, "matrix": matrix, "students": students}


@app.get("/api/datasets/{dataset_id}/groups")
async def groups(dataset_id: str, mode: str = "similar", size: int = 4) -> Dict[str, Any]:
    data = _load_dataset(dataset_id)
    rows = data["rows"]
    df = pd.DataFrame(rows)
    df = df.rename(columns={"math": "Math", "science": "Science", "english": "English"})
    sim_raw, score = _similarity_matrix(df, mode)
    size = max(2, min(size, 8))
    remaining = set(range(len(rows)))
    result = []
    group_num = 1
    while remaining:
        seed = max(remaining, key=lambda i: sum(rows[i][field] for field in ("math", "science", "english")))
        remaining.remove(seed)
        picks = [seed]
        while len(picks) < size and remaining:
            avg_score = {j: float(np.mean([score[j][k] for k in picks])) for j in remaining}
            nxt = max(avg_score.items(), key=lambda kv: kv[1])[0]
            picks.append(nxt)
            remaining.remove(nxt)
        members = [
            {
                "student_id": rows[i]["id"],
                "name": rows[i]["name"],
                "average": round((rows[i]["math"] + rows[i]["science"] + rows[i]["english"]) / 3, 2),
                "scores": {subject: rows[i][subject.lower()] for subject in SUBJECTS},
            }
            for i in picks
        ]
        avg_sim = float(np.mean([sim_raw[a][b] for a in picks for b in picks if a != b])) if len(picks) > 1 else 1.0
        result.append({"group_id": f"G{group_num}", "members": members, "cohesion": round(avg_sim, 4)})
        group_num += 1
    return {"mode": mode, "group_size": size, "groups": result}


@app.get("/api/datasets/{dataset_id}/students/{student_id}")
async def student_profile(dataset_id: str, student_id: str) -> Dict[str, Any]:
    data = _load_dataset(dataset_id)
    rows = data["rows"]
    idx = next((i for i, r in enumerate(rows) if r["id"] == student_id), None)
    if idx is None:
        raise HTTPException(404, "Student not found")

    student = rows[idx]
    scores = {subject: student[subject.lower()] for subject in SUBJECTS}
    average = round(sum(scores.values()) / 3, 2)
    passed = {subject: scores[subject] >= data["meta"].get("pass_threshold", DEFAULT_PASS) for subject in SUBJECTS}
    grades = {subject: ("A" if scores[subject] >= data["meta"].get("a_threshold", DEFAULT_A) else "B" if scores[subject] >= 70 else "C" if scores[subject] >= 55 else "D" if scores[subject] >= data["meta"].get("pass_threshold", DEFAULT_PASS) else "F") for subject in SUBJECTS}

    df = pd.DataFrame(rows)
    df = df.rename(columns={"math": "Math", "science": "Science", "english": "English"})
    class_avgs = df[SUBJECTS].mean(axis=1).values
    rank = int((class_avgs > average).sum()) + 1

    result_buddies = {}
    for mode in ("similar", "complementary"):
        sim_raw, score = _similarity_matrix(df, mode)
        s = score[idx].copy()
        s[idx] = -np.inf
        top_idx = np.argsort(-s)[:3]
        result_buddies[mode] = [
            {
                "student_id": rows[int(j)]["id"],
                "name": rows[int(j)]["name"],
                "score": round(float(score[idx][int(j)]), 4),
                "cosine": round(float(sim_raw[idx][int(j)]), 4),
                "scores": {subject: rows[int(j)][subject.lower()] for subject in SUBJECTS},
            }
            for j in top_idx
        ]

    return {
        "student": {
            "id": student["id"],
            "name": student["name"],
            "scores": scores,
            "attendance": student["attendance"],
            "average": average,
            "grades": grades,
            "passed_all": all(passed.values()),
            "passed": passed,
            "rank": rank,
            "class_size": len(rows),
            "strongest_subject": max(scores, key=scores.get),
            "weakest_subject": min(scores, key=scores.get),
        },
        "buddies": result_buddies,
        "thresholds": {"pass": data["meta"].get("pass_threshold", DEFAULT_PASS), "a": data["meta"].get("a_threshold", DEFAULT_A)},
    }


@app.get("/api/datasets/{dataset_id}/export")
async def export_report(dataset_id: str) -> Dict[str, Any]:
    data = _load_dataset(dataset_id)
    return {
        "dataset": data["meta"],
        "statistics": await stats(dataset_id),
        "probabilities": await probabilities(dataset_id),
        "similarity": await similarity(dataset_id),
        "groups": await groups(dataset_id),
    }


@app.get("/api/datasets/{dataset_id}/export/csv")
async def export_csv(dataset_id: str) -> Response:
    data = _load_dataset(dataset_id)
    rows = data["rows"]
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["name", "math", "science", "english", "attendance"])
    for row in rows:
        writer.writerow([row["name"], row["math"], row["science"], row["english"], row["attendance"]])
    content = out.getvalue()
    headers = {"Content-Disposition": f"attachment; filename={dataset_id}.csv"}
    return Response(content=content, media_type="text/csv", headers=headers)
