import random

import numpy as np
import pandas as pd


np.random.seed(42)
random.seed(42)

first_names = [
    "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Sai", "Ayaan", "Krishna",
    "Ishaan", "Shaurya", "Ananya", "Aadhya", "Diya", "Saanvi", "Priya", "Neha",
    "Riya", "Kriti", "Pooja", "Kavya", "Rahul", "Rohan", "Amit", "Karan",
    "Vikram", "Sneha", "Nidhi", "Tanvi", "Rashi", "Meera",
]

data = []
for name in first_names:
    attendance = np.random.randint(60, 101)
    base_score = attendance * 0.8

    math_grade = min(100, max(0, int(np.random.normal(base_score, 10))))
    science_grade = min(100, max(0, int(np.random.normal(base_score, 8))))
    english_grade = min(100, max(0, int(np.random.normal(base_score + 5, 7))))

    if random.random() < 0.05:
        math_grade = np.nan

    data.append([name, math_grade, science_grade, english_grade, attendance])

df = pd.DataFrame(
    data,
    columns=["Student_Name", "Math_Score", "Science_Score", "English_Score", "Attendance_Pct"],
)
df.to_csv("student_data.csv", index=False)
print("Saved student_data.csv")
