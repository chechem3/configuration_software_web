# csv_polars.py : lazy scan + group-by with polars (another common data-frame choice).
# Usage: python csv_polars.py <data.csv>
import sys

import polars as pl

from benchutil import Timer, report

with Timer() as t:
    g = (
        pl.scan_csv(sys.argv[1])
        .group_by("group")
        .agg(pl.len().alias("count"), pl.col("value").sum().alias("sum"), pl.col("value").min().alias("min"), pl.col("value").max().alias("max"))
        .collect()
    )
rows = int(g["count"].sum())
check = f"{rows}|{g['sum'].sum():.3f}|{g['min'].sum():.3f}|{g['max'].sum():.3f}|{rows}"
report("csv", t.ms, rows, check, {"polars": pl.__version__})
