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
OUTPUT = WEB_DIR / "psdword.js"
FS = 1_024_000
SEGMENT_SECONDS = 10
SEGMENT = FS * SEGMENT_SECONDS
RESOLUTION = FS / SEGMENT
LOW_MAX = 25_600
LOW_DISPLAY_BINS = int(round(1 / RESOLUTION))
LOW_PEAK_TOP = 1_000
LOW_PEAK_REMOVALS = [(22, 28), (48, 52)]
VIBRATION_BAND_EDGES = [(index * 1_000, (index + 1) * 1_000) for index in range(25)] + [
    (25_000, 25_600)
]


def band_power(psd: np.ndarray, df: float, low_hz: float, high_hz: float) -> float:
    start = int(round(low_hz / df))
    stop = int(round(high_hz / df))
    return float(np.sum(psd[start:stop]) * df)


def psd_from_segment(segment: np.ndarray, window: np.ndarray, window_power: float, one_sided: np.ndarray):
    spectrum = np.fft.rfft(segment * window)
    return (
        (spectrum.real * spectrum.real + spectrum.imag * spectrum.imag)
        / (FS * window_power)
        * one_sided
    )


def main() -> None:
    meta = pd.read_csv(TEMP / "valve_third_session_meta.csv").sort_values(["folder", "start"])
    window = np.hanning(SEGMENT)
    window_power = float(window @ window)
    one_sided = np.ones(SEGMENT // 2 + 1)
    one_sided[1:-1] = 2
    short_window = np.hanning(FS)
    short_window_power = float(short_window @ short_window)
    short_one_sided = np.ones(FS // 2 + 1)
    short_one_sided[1:-1] = 2
    short_resolution = 1.0
    result = {
        "fs": FS,
        "segmentSeconds": SEGMENT_SECONDS,
        "resolutionHz": RESOLUTION,
        "lowFrequency": [index + 0.5 for index in range(LOW_MAX)],
        "vibrationBandEdgesHz": VIBRATION_BAND_EDGES,
        "lowPeakNotchMeta": {
            "windowSeconds": 1,
            "windowsPerSession": SEGMENT_SECONDS,
            "removedHz": LOW_PEAK_REMOVALS,
            "baseline": "higher Good",
        },
        "sessions": {},
    }
    started = time.time()

    for index, (folder, group) in enumerate(meta.groupby("folder", sort=True), 1):
        eligible = group[group["duration_s"] >= SEGMENT_SECONDS - 1e-6]
        source = (eligible if len(eligible) else group).iloc[0]
        path = SOURCE_ROOT / source.file
        data = pd.read_csv(
            path,
            skiprows=2,
            header=0,
            usecols=[1, 2],
            dtype=np.float64,
        ).to_numpy()[:SEGMENT]
        if len(data) < SEGMENT:
            raise ValueError(f"{path} does not contain a full 10 second segment")

        record = {
            "file": source.file,
            "chunks": {},
            "vibrationBands": {},
            "lowPeakNotch": {},
        }
        for channel in (0, 1):
            segment = data[:, channel]
            segment = segment - segment.mean()
            psd = psd_from_segment(segment, window, window_power, one_sided)
            low = psd[0 : int(LOW_MAX / RESOLUTION)].reshape(
                LOW_MAX,
                LOW_DISPLAY_BINS,
            ).max(axis=1)
            record["chunks"][f"ch{channel + 1}"] = {
                "low": [10 * math.log10(max(float(value), 1e-30)) for value in low],
            }
            channel_name = f"ch{channel + 1}"
            record["vibrationBands"][channel_name] = {
                "powerV2": [
                    band_power(psd, RESOLUTION, low_hz, high_hz)
                    for low_hz, high_hz in VIBRATION_BAND_EDGES
                ]
            }

            before_windows = []
            after_windows = []
            for start in range(0, SEGMENT, FS):
                one_second = data[start : start + FS, channel]
                one_second = one_second - float(np.mean(one_second))
                short_psd = psd_from_segment(
                    one_second,
                    short_window,
                    short_window_power,
                    short_one_sided,
                )
                before = band_power(short_psd, short_resolution, 0, LOW_PEAK_TOP)
                removed = sum(
                    band_power(short_psd, short_resolution, low_hz, high_hz)
                    for low_hz, high_hz in LOW_PEAK_REMOVALS
                )
                before_windows.append(before)
                after_windows.append(max(before - removed, 0.0))

            record["lowPeakNotch"][channel_name] = {
                "beforeV2": float(np.median(before_windows)),
                "afterV2": float(np.median(after_windows)),
            }
        result["sessions"][folder] = record
        print(
            f"processed {index}/{meta['folder'].nunique()} {folder} "
            f"file={source.file} elapsed={time.time() - started:.1f}s",
            flush=True,
        )

    OUTPUT.write_text(
        "window.VALVE_PSDWORD = "
        + json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        + ";\n",
        encoding="utf-8",
    )
    print(f"Wrote {OUTPUT} ({OUTPUT.stat().st_size / 1024:.1f} KiB)")


if __name__ == "__main__":
    main()
