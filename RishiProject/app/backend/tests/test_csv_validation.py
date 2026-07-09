import pandas as pd
import pytest
from fastapi import HTTPException
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from main import _clean_df


def test_clean_df_rejects_missing_required_columns():
    df = pd.DataFrame({"Name": ["A"], "Math": [80], "Science": [75]})

    with pytest.raises(HTTPException) as exc_info:
        _clean_df(df)

    assert "Missing required columns: English, Attendance" in str(exc_info.value.detail)


def test_clean_df_accepts_required_columns():
    df = pd.DataFrame({
        "Name": ["A"],
        "Math": [80],
        "Science": [75],
        "English": [70],
        "Attendance": [90],
    })

    cleaned = _clean_df(df)

    assert list(cleaned.columns) == ["Name", "Math", "Science", "English", "Attendance"]
    assert cleaned.iloc[0]["Name"] == "A"
