from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
import pandas as pd


WEB_DIR = Path(__file__).parent
LOCAL_DATA_DIR = WEB_DIR.parent / "统计方法数据"
TEMP = LOCAL_DATA_DIR if LOCAL_DATA_DIR.exists() else Path.home() / "AppData" / "Local" / "Temp"
OUTPUT = WEB_DIR / "data.js"

FEATURES = [
    {"id": "low_0_100", "label": "0–100 Hz｜极低频总能量", "group": "低频范围", "domain": "vibration"},
    {"id": "mains_22_28", "label": "22–28 Hz｜约 25 Hz 周期成分", "group": "低频范围", "domain": "vibration"},
    {"id": "vib_2_3k", "label": "2–3 kHz｜中低频候选", "group": "中低频候选", "domain": "vibration"},
    {"id": "vib_3_4k", "label": "3–4 kHz｜中低频候选", "group": "中低频候选", "domain": "vibration"},
    {
        "id": "vib_1_3k",
        "label": "1–3 kHz｜DN125 低频下降候选",
        "group": "当前数据振动候选",
        "domain": "vibration",
        "gridBins": ["v01", "v02"],
    },
    {
        "id": "vib_13_25k",
        "label": "13–25 kHz｜振动频段内占比候选",
        "group": "当前数据振动候选",
        "domain": "vibration",
        "gridBins": ["v13", "v14", "v15", "v16", "v17", "v18", "v19", "v20", "v21", "v22", "v23", "v24"],
    },
]


def clean_number(value):
    value = float(value)
    return value if math.isfinite(value) else None


def caliber_info(folder: str):
    if folder.startswith("65口径"):
        return "dn65_straight", "DN65 直通"
    if folder.startswith("100口径"):
        return "dn100_straight", "DN100 直通"
    if folder.startswith("125口径 直通"):
        return "dn125_straight", "DN125 直通"
    if folder.startswith("125口径 弯角"):
        return "dn125_elbow", "DN125 弯角"
    return "unknown", folder


def state_value(folder: str):
    return "Good" if "\\好阀门\\" in folder or folder.endswith("\\好阀门") else "Bad"


def short_session(folder: str):
    if "\\第一个" in folder or folder.endswith("\\好阀门"):
        suffix = "1"
    elif "\\第二个" in folder:
        suffix = "2"
    elif "\\第三个" in folder:
        suffix = "3"
    elif "\\第四个" in folder:
        suffix = "4"
    else:
        suffix = folder.rsplit("\\", 1)[-1]
    return ("G" if state_value(folder) == "Good" else "B") + suffix


def main():
    source_root = Path(__file__).parents[1] / "东阀第三次测试-噪音环境测试"
    session_spectral = pd.read_csv(TEMP / "valve_third_session_spectral_features.csv")
    sessions = pd.read_csv(TEMP / "valve_third_basic_features.csv")
    session_meta = pd.read_csv(TEMP / "valve_third_session_meta.csv")
    segment = pd.read_csv(TEMP / "valve_third_segment_features_clean.csv")
    session_grid = pd.read_csv(TEMP / "valve_third_session_grid.csv")
    segment_grid = pd.read_csv(TEMP / "valve_third_segment_grid_power.csv")
    vibration_grid_columns = {}
    for channel in (1, 2):
        columns = []
        for index in list(range(25)) + [26]:
            column = f"ch{channel}_v{index:02d}_" + (
                f"{index}_{index + 1}k" if index < 25 else "25_25k"
            )
            columns.append(column)
        vibration_grid_columns[channel] = columns
        segment_grid[f"ch{channel}_vibration_total_power"] = segment_grid[columns].sum(axis=1)
    merge_columns = ["folder", "file", "segment_index"]
    for channel in (1, 2):
        merge_columns.extend([
            f"ch{channel}_vibration_total_power",
            *vibration_grid_columns[channel],
        ])
    segment = segment.merge(
        segment_grid[merge_columns],
        on=["folder", "file", "segment_index"],
        how="left",
        validate="one_to_one",
    )

    session_rows = []
    window_series = {}
    chunks = {}

    for _, row in session_spectral.iterrows():
        folder = row["folder"]
        caliber_id, caliber_label = caliber_info(folder)
        state = state_value(folder)
        files = sessions[sessions["file"].str.rsplit("\\", n=1).str[0] == folder]
        meta = session_meta[session_meta["folder"] == folder].sort_values("start")
        segments = segment[segment["folder"] == folder]

        flags = []
        if caliber_id == "dn100_straight" and state == "Good":
            flags.append("未水检，“Good”标签未确认")
        if caliber_id == "dn125_elbow" and not (sessions["file"].str.contains("125口径 弯角", regex=False) & sessions["state"].eq("Bad")).any():
            flags.append("没有坏阀门对照")
        if "65口径\\坏阀门\\第二个" in folder:
            flags.append("包含现场标注为“有推车干扰”的数据块")
        for channel in (1, 2):
            contaminated = int((segments[f"ch{channel}_kurtosis"] > 10).sum())
            if contaminated:
                flags.append(f"CH{channel} 有 {contaminated} 个强冲击窗口")

        feature_values = {}
        custom_values = {}
        for feature in FEATURES:
            for channel in (1, 2):
                if "gridBins" in feature:
                    pieces = []
                    for band in feature["gridBins"]:
                        index = int(band[1:])
                        pieces.append(f"ch{channel}_v{index:02d}_{index}_{index + 1}k")
                    power = segments[pieces].sum(axis=1)
                else:
                    power = segments[f"ch{channel}_{feature['id']}_power"]
                ratio = power / segments[f"ch{channel}_vibration_total_power"]
                custom_values[f"ch{channel}_{feature['id']}"] = {
                    "power": power,
                    "ratio": ratio,
                }
        for channel in (1, 2):
            feature_values[f"ch{channel}"] = {}
            for feature in FEATURES:
                band = feature["id"]
                custom = custom_values[f"ch{channel}_{band}"]
                feature_values[f"ch{channel}"][band] = {
                    "power_med": clean_number(custom["power"].median()),
                    "power_mean": clean_number(custom["power"].mean()),
                    "ratio_med": clean_number(custom["ratio"].median()),
                    "ratio_mean": clean_number(custom["ratio"].mean()),
                }

        series = {}
        for feature in FEATURES:
            band = feature["id"]
            for channel in (1, 2):
                custom = custom_values[f"ch{channel}_{band}"]
                series[f"ch{channel}_{band}"] = {
                    "power": [clean_number(v) for v in custom["power"].tolist()],
                    "ratio": [clean_number(v) for v in custom["ratio"].tolist()],
                }
        window_series[folder] = {
            "segmentSeconds": [clean_number(v) for v in segments["segment_len_s"].tolist()],
            "features": series,
        }

        chunk_records = []
        for item in meta.itertuples(index=False):
            chunk_records.append(
                {
                    "name": item.name,
                    "start": str(item.start),
                    "duration": clean_number(item.duration_s),
                    "gapBefore": clean_number(item.gap_before_s) if pd.notna(item.gap_before_s) else None,
                    "kind": "VK 续写" if item.name.startswith("VK") else "数字分块",
                }
            )
        chunks[folder] = chunk_records

        session_rows.append(
            {
                "id": folder,
                "short": short_session(folder),
                "caliberId": caliber_id,
                "caliber": caliber_label,
                "state": state,
                "files": int(len(files)),
                "windows": int(len(segments)),
                "duration": clean_number(files["duration_s"].sum()),
                "start": str(meta["start"].min()),
                "end": str(meta["end"].max()),
                "maxGap": clean_number(meta["gap_before_s"].max()) if len(meta) else None,
                "rms": {
                    "ch1": clean_number(row["ch1_rms_med"]),
                    "ch2": clean_number(row["ch2_rms_med"]),
                },
                "flags": list(dict.fromkeys(flags)),
                "features": feature_values,
            }
        )

    spectrum = {}
    for _, row in session_grid.iterrows():
        folder = row["folder"]
        spectrum[folder] = {"ch1": {}, "ch2": {}}
        for channel in (1, 2):
            vib = []
            for index in list(range(25)) + [26]:
                column = f"ch{channel}_v{index:02d}_" + (
                    f"{index}_{index + 1}k" if index < 25 else "25_25k"
                )
                value = row.get(column + "_med")
                if value is None or pd.isna(value):
                    continue
                center = index + 0.5 if index < 25 else 25.3
                vib.append([center, clean_number(value)])
            spectrum[folder][f"ch{channel}"] = {"vibration": vib}

    payload = {
        "generated": "2026-12-14",
        "sourceRoot": str(source_root),
        "meta": {
            "files": int(len(sessions)),
            "sessions": int(len(session_rows)),
            "duration": clean_number(sessions["duration_s"].sum()),
            "sizeGb": clean_number(sum(path.stat().st_size for path in source_root.rglob("*.csv")) / 1024**3),
        },
        "calibers": [
            {"id": "dn65_straight", "label": "DN65 直通"},
            {"id": "dn100_straight", "label": "DN100 直通"},
            {"id": "dn125_straight", "label": "DN125 直通"},
            {"id": "dn125_elbow", "label": "DN125 弯角"},
        ],
        "features": FEATURES,
        "sessions": session_rows,
        "windowSeries": window_series,
        "chunks": chunks,
        "spectrum": spectrum,
    }
    OUTPUT.write_text(
        "window.VALVE_DATA = "
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        + ";\n",
        encoding="utf-8",
    )
    print(f"Wrote {OUTPUT} ({OUTPUT.stat().st_size / 1024:.1f} KiB)")


if __name__ == "__main__":
    main()
