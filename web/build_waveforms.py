from __future__ import annotations

import json
import math
import time
from pathlib import Path

import numpy as np
import pandas as pd


WEB_DIR = Path(__file__).parent
LOCAL_DATA_DIR = WEB_DIR.parent / "统计方法数据"
TEMP = LOCAL_DATA_DIR if LOCAL_DATA_DIR.exists() else Path.home() / "AppData" / "Local" / "Temp"
SOURCE_ROOT = WEB_DIR.parent / "东阀第三次测试-噪音环境测试"
OUTPUT = WEB_DIR / "waveforms.js"
FS = 1_024_000
BLOCK = 51_200


def finite(value: float) -> float:
    value = float(value)
    return value if math.isfinite(value) else 0.0


def main() -> None:
    meta = pd.read_csv(TEMP / "valve_third_session_meta.csv").sort_values(["folder", "start"])
    result = {}
    started = time.time()

    for folder_index, (folder, group) in enumerate(meta.groupby("folder", sort=True), 1):
        ch1 = []
        ch2 = []
        chunks = []
        valid_seconds = 0.0

        for row in group.itertuples(index=False):
            path = SOURCE_ROOT / row.file
            data = pd.read_csv(
                path,
                skiprows=2,
                header=0,
                usecols=[1, 2],
                dtype=np.float64,
            ).to_numpy()
            full_blocks = len(data) // BLOCK
            start_block = len(ch1)

            if full_blocks:
                shaped = data[: full_blocks * BLOCK].reshape(full_blocks, BLOCK, 2)
                mins = shaped.min(axis=1)
                maxs = shaped.max(axis=1)
                ch1.extend(zip(mins[:, 0].tolist(), maxs[:, 0].tolist()))
                ch2.extend(zip(mins[:, 1].tolist(), maxs[:, 1].tolist()))

            remainder = data[full_blocks * BLOCK :]
            if len(remainder):
                ch1.append((float(remainder[:, 0].min()), float(remainder[:, 0].max())))
                ch2.append((float(remainder[:, 1].min()), float(remainder[:, 1].max())))
                valid_seconds += len(remainder) / FS
            valid_seconds += full_blocks * BLOCK / FS

            chunks.append(
                {
                    "name": row.name,
                    "startBlock": int(start_block),
                    "endBlock": int(len(ch1)),
                    "gapBefore": finite(row.gap_before_s) if pd.notna(row.gap_before_s) else None,
                }
            )

        result[folder] = {
            "blockSeconds": BLOCK / FS,
            "duration": finite(valid_seconds),
            "ch1": [[finite(lo), finite(hi)] for lo, hi in ch1],
            "ch2": [[finite(lo), finite(hi)] for lo, hi in ch2],
            "chunks": chunks,
        }
        print(
            f"processed session {folder_index}/{meta['folder'].nunique()} "
            f"{folder} elapsed={time.time() - started:.1f}s",
            flush=True,
        )

    OUTPUT.write_text(
        "window.VALVE_WAVEFORMS = "
        + json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        + ";\n",
        encoding="utf-8",
    )
    print(f"Wrote {OUTPUT} ({OUTPUT.stat().st_size / 1024:.1f} KiB)")


if __name__ == "__main__":
    main()
