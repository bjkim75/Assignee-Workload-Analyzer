import json
from pathlib import Path

import pandas as pd


FILE = Path(r"C:\Users\SKTelecom\work\Assignee Workload Analyzer\BSS_분석용_20260824.xlsx")


def clean(v):
    if pd.isna(v):
        return None
    if isinstance(v, pd.Timestamp):
        return v.isoformat()
    return str(v).strip()


xls = pd.ExcelFile(FILE)
result = {"file": str(FILE), "sheets": []}
for sheet in xls.sheet_names:
    preview = pd.read_excel(FILE, sheet_name=sheet, header=None, nrows=20)
    rows = []
    for idx, row in preview.iterrows():
        vals = [clean(v) for v in row.tolist()]
        nonempty = [v for v in vals if v not in (None, "")]
        rows.append({"row": int(idx + 1), "nonempty_count": len(nonempty), "values": nonempty[:30]})
    result["sheets"].append({"name": sheet, "preview_rows": rows})

print(json.dumps(result, ensure_ascii=False, indent=2))
