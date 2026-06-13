import pandas as pd
import json
import os
import math

csv_path = "enriched_feedback.csv"
json_path = os.path.join("my-project", "src", "feedback_data.json")

if os.path.exists(csv_path):
    df = pd.read_csv(csv_path)
    # Convert dataframe to list of dicts
    records = df.to_dict(orient="records")
    
    # Replace NaN/NaT values with None at the dict level so they serialize to valid JSON 'null'
    cleaned_records = []
    for r in records:
        cleaned_record = {}
        for k, v in r.items():
            if pd.isna(v) or (isinstance(v, float) and math.isnan(v)):
                cleaned_record[k] = None
            else:
                cleaned_record[k] = v
        cleaned_records.append(cleaned_record)
    
    # Write to JSON
    os.makedirs(os.path.dirname(json_path), exist_ok=True)
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(cleaned_records, f, indent=2, ensure_ascii=False)
    print(f"Successfully converted {len(cleaned_records)} records from CSV to valid JSON at {json_path}")
else:
    print("Error: enriched_feedback.csv not found.")

