# csv_pandas.py : the common "just use pandas" way.
# Usage: python csv_pandas.py <data.csv>
import sys

import pandas as pd

from benchutil import Timer, report

with Timer() as t:
    df = pd.read_csv(sys.argv[1], usecols=["group", "value"], dtype={"group": "category"})
    g = df.groupby("group", observed=True)["value"].agg(["count", "sum", "min", "max"])
rows = int(g["count"].sum())
check = f"{rows}|{g['sum'].sum():.3f}|{g['min'].sum():.3f}|{g['max'].sum():.3f}|{rows}"
report("csv", t.ms, rows, check, {"pandas": pd.__version__})
