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
OUTPUT = WEB_DIR / "plotdata.js"
FS = 1_024_000
WAVEFORM_SECONDS = 2.0
WAVEFORM_BIN = 512


def finite(value: float) -> float:
    value = float(value)
    return value if math.isfinite(value) else 0.0


def main() -> None:
    meta = pd.read_csv(TEMP / "valve_third_session_meta.csv").sort_values(["folder", "start"])
    grid = pd.read_csv(TEMP / "valve_third_segment_grid_power.csv")
    result = {
        "fs": FS,
        "waveformSeconds": WAVEFORM_SECONDS,
        "waveformBinSeconds": WAVEFORM_BIN / FS,
        "wave2s": {},
        "windowGrids": {},
    }
    started = time.time()

    vibration_bins = [f"v{index:02d}" for index in range(25)] + ["v26"]

    for folder_index, (folder, group) in enumerate(meta.groupby("folder", sort=True), 1):
        short_data = []
        short_remaining = int(WAVEFORM_SECONDS * FS)

        for row in group.itertuples(index=False):
            path = SOURCE_ROOT / row.file
            data = pd.read_csv(
                path,
                skiprows=2,
                header=0,
                usecols=[1, 2],
                dtype=np.float64,
            ).to_numpy()

            if short_remaining > 0:
                short_data.append(data[:short_remaining].copy())
                short_remaining -= min(short_remaining, len(data))

        short = np.concatenate(short_data) if short_data else np.empty((0, 2))
        short_bins = len(short) // WAVEFORM_BIN
        wave = {}
        if short_bins:
            shaped = short[: short_bins * WAVEFORM_BIN].reshape(short_bins, WAVEFORM_BIN, 2)
            mins = shaped.min(axis=1)
            maxs = shaped.max(axis=1)
            for channel in (1, 2):
                wave[f"ch{channel}"] = [
                    [finite(mins[index, channel - 1]), finite(maxs[index, channel - 1])]
                    for index in range(short_bins)
                ]
        result["wave2s"][folder] = wave

        folder_grid = grid[grid["folder"] == folder]
        session_grid = {"ch1": {}, "ch2": {}}
        for channel in (1, 2):
            vibration = []
            for row_index in range(len(folder_grid)):
                row_values = folder_grid.iloc[row_index]
                vib_row = []
                for band in vibration_bins:
                    index = int(band[1:])
                    column = f"ch{channel}_v{index:02d}_" + (
                        f"{index}_{index + 1}k" if index < 25 else "25_25k"
                    )
                    vib_row.append(finite(row_values[column]))
                vibration.append(vib_row)
            session_grid[f"ch{channel}"] = {
                "vibration": vibration,
            }
        result["windowGrids"][folder] = session_grid

        print(
            f"processed session {folder_index}/{meta['folder'].nunique()} "
            f"{folder} elapsed={time.time() - started:.1f}s",
            flush=True,
        )

    OUTPUT.write_text(
        "window.VALVE_PLOTDATA = "
        + json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        + ";\n",
        encoding="utf-8",
    )
    print(f"Wrote {OUTPUT} ({OUTPUT.stat().st_size / 1024:.1f} KiB)")


if __name__ == "__main__":
    main()
