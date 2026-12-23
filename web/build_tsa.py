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
OUTPUT = WEB_DIR / "tsa.js"
FS = 1_024_000
SEGMENT_SECONDS = 10
SEGMENT = FS * SEGMENT_SECONDS
RAW_BINS = 256

REFERENCE_CONFIG = {
    "dn65_straight": {
        "enabled": True,
        "nominalHz": 25.0,
        "searchHalfWidthHz": 1.0,
        "bandHalfWidthHz": 1.0,
        "label": "约 25 Hz",
    },
    "dn100_straight": {
        "enabled": True,
        "nominalHz": 249.0,
        "searchHalfWidthHz": 1.5,
        "bandHalfWidthHz": 1.0,
        "label": "约 249 Hz",
    },
    "dn125_straight": {
        "enabled": False,
        "reason": "未找到稳定的窄带 TSA 参考频点；候选峰同步占比低且随数据段漂移。",
    },
    "dn125_elbow": {
        "enabled": True,
        "nominalHz": 14.0,
        "searchHalfWidthHz": 1.5,
        "bandHalfWidthHz": 1.0,
        "label": "约 14 Hz",
        "note": "仅有一条 Good 会话，没有 Bad 对照。",
    },
}


def caliber_id(folder: str) -> str:
    if folder.startswith("65口径"):
        return "dn65_straight"
    if folder.startswith("100口径"):
        return "dn100_straight"
    if folder.startswith("125口径 直通"):
        return "dn125_straight"
    if folder.startswith("125口径 弯角"):
        return "dn125_elbow"
    return "unknown"


def finite(value: float) -> float:
    value = float(value)
    return value if math.isfinite(value) else 0.0


def phase_average(signal: np.ndarray, phase: np.ndarray, bins: int):
    phase_cycles = phase / (2 * np.pi)
    delta = np.diff(phase_cycles)
    positive = delta[delta > 0]
    median = float(np.median(positive)) if len(positive) else 0.0
    breaks = [0]
    if median > 0:
        bad = np.where((delta <= 0) | (delta > 3 * median))[0] + 1
        breaks.extend(int(value) for value in bad)
    breaks.append(len(signal))
    rows = []
    for start, stop in zip(breaks[:-1], breaks[1:]):
        if stop - start < 2:
            continue
        p = phase_cycles[start:stop]
        y = signal[start:stop]
        keep = np.r_[True, np.diff(p) > 0]
        p = p[keep]
        y = y[keep]
        first_cycle = math.ceil(math.ceil(p[0] * bins) / bins)
        end_cycle = math.floor(math.floor(p[-1] * bins) / bins)
        if end_cycle <= first_cycle:
            continue
        targets = np.arange(first_cycle * bins, end_cycle * bins) / bins
        values = np.interp(targets, p, y)
        rows.append(values.reshape(-1, bins))
    if not rows:
        return None
    cycles = np.vstack(rows)
    average = cycles.mean(axis=0)
    residual = cycles - average
    residual_rms_phase = np.sqrt(np.mean(residual * residual, axis=0))
    residual_rms_by_cycle = np.sqrt(np.mean(residual * residual, axis=1))
    cycle_count = len(cycles)
    sample_indices = sorted(
        {
            int(round((cycle_count - 1) * 0.25)),
            int(round((cycle_count - 1) * 0.75)),
        }
    )
    sample_cycles = [
        {
            "cycleIndex": int(index + 1),
            "residualMv": [float(value) for value in residual[index]],
        }
        for index in sample_indices
    ]
    return {
        "average": average,
        "residualRmsPhase": residual_rms_phase,
        "residualRmsByCycle": residual_rms_by_cycle,
        "sampleCycles": sample_cycles,
        "averageRms": float(np.sqrt(np.mean(average * average))),
        "residualRms": float(np.sqrt(np.mean(residual * residual))),
        "cycles": int(len(cycles)),
    }


def analytic_from_positive(spectrum: np.ndarray, mask: np.ndarray, length: int):
    full = np.zeros(length, dtype=np.complex128)
    full[: len(spectrum)] = 2 * spectrum * mask
    return np.fft.ifft(full)


def analyze_segment_channel(
    block: np.ndarray,
    channel: int,
    frequencies: np.ndarray,
    reference_start_bin: int,
    reference_bins: int,
    nominal_hz: float,
    search_half_width_hz: float,
    band_half_width_hz: float,
):
    x = block[:, channel] - float(np.mean(block[:, channel]))
    x_mv = x * 1000
    signal_rms_mv = float(np.sqrt(np.mean(x_mv * x_mv)))
    spectrum = np.fft.rfft(x)
    reference_power = (
        np.abs(spectrum[reference_start_bin : reference_start_bin + reference_bins]) ** 2
        * (2.0 / (SEGMENT ** 2))
    )
    if reference_start_bin == 0 and len(reference_power):
        reference_power[0] *= 0.5

    raw_mask_peak = (frequencies >= nominal_hz - search_half_width_hz) & (
        frequencies <= nominal_hz + search_half_width_hz
    )
    raw_indices = np.flatnonzero(raw_mask_peak)
    raw_peak_index = int(raw_indices[np.argmax(np.abs(spectrum[raw_indices]))])
    raw_frequency = float(frequencies[raw_peak_index])
    raw_band = (frequencies >= raw_frequency - band_half_width_hz) & (
        frequencies <= raw_frequency + band_half_width_hz
    )
    raw_analytic = analytic_from_positive(spectrum, raw_band, SEGMENT)
    raw_phase = np.unwrap(np.angle(raw_analytic))
    del raw_analytic
    raw_tsa = phase_average(x_mv, raw_phase, RAW_BINS)
    if raw_tsa is None:
        return None
    synchronous_pct = (
        100 * (raw_tsa["averageRms"] ** 2) / (signal_rms_mv ** 2)
        if signal_rms_mv > 0
        else 0.0
    )
    return {
        "frequencyHz": raw_frequency,
        "cycles": raw_tsa["cycles"],
        "average": raw_tsa["average"],
        "residualRmsPhase": raw_tsa["residualRmsPhase"],
        "residualRmsByCycle": raw_tsa["residualRmsByCycle"],
        "sampleCycles": raw_tsa["sampleCycles"],
        "referencePower": reference_power,
        "averageRms": raw_tsa["averageRms"],
        "residualRms": raw_tsa["residualRms"],
        "signalRmsMv": signal_rms_mv,
        "synchronousPct": synchronous_pct,
    }


def main() -> None:
    meta = pd.read_csv(TEMP / "valve_third_session_meta.csv").sort_values(["folder", "start"])
    result = {
        "_meta": {
            "fs": FS,
            "segmentSeconds": SEGMENT_SECONDS,
            "referenceSpectrumStepHz": FS / SEGMENT,
            "referenceSpectrumWindow": "参考频点低于40Hz时显示0–80Hz；否则显示参考频点±40Hz",
            "aggregation": "all complete 10s contiguous blocks per session",
            "scalarAggregation": "median across complete 10s blocks",
            "curveSource": "representative block closest to median synchronousPct",
            "referenceByCaliber": REFERENCE_CONFIG,
        }
    }
    started = time.time()
    frequencies = np.fft.rfftfreq(SEGMENT, 1 / FS)
    frequency_step = FS / SEGMENT

    for index, (folder, group) in enumerate(meta.groupby("folder", sort=True), 1):
        caliber = caliber_id(folder)
        config = REFERENCE_CONFIG.get(caliber)
        if config is None:
            raise ValueError(f"unknown caliber for TSA: {folder}")
        if not config.get("enabled", False):
            result[folder] = {
                "caliberId": caliber,
                "enabled": False,
                "reason": config["reason"],
                "referenceConfig": config,
                "channels": {},
            }
            print(
                f"skipped TSA {index}/{meta['folder'].nunique()} {folder} "
                f"reason={config['reason']}",
                flush=True,
            )
            continue

        eligible = group[group["duration_s"] >= SEGMENT_SECONDS - 1e-6]
        if not len(eligible):
            raise ValueError(f"{folder} has no complete 10 second block")
        if config["nominalHz"] < 40.0:
            spectrum_start_hz = 0.0
            spectrum_end_hz = 80.0
        else:
            spectrum_start_hz = max(0.0, config["nominalHz"] - 40.0)
            spectrum_end_hz = config["nominalHz"] + 40.0
        reference_start_bin = int(round(spectrum_start_hz / frequency_step))
        reference_bins = int(round((spectrum_end_hz - spectrum_start_hz) / frequency_step)) + 1

        channel_segments = {0: [], 1: []}
        source_files = []
        for row in eligible.itertuples(index=False):
            path = SOURCE_ROOT / row.file
            data = pd.read_csv(
                path,
                skiprows=2,
                header=0,
                usecols=[1, 2],
                dtype=np.float64,
            ).to_numpy()
            full_blocks = len(data) // SEGMENT
            if not full_blocks:
                continue
            source_files.append(row.file)
            for block_index in range(full_blocks):
                block = data[block_index * SEGMENT : (block_index + 1) * SEGMENT]
                for channel in (0, 1):
                    analyzed = analyze_segment_channel(
                        block,
                        channel,
                        frequencies,
                        reference_start_bin,
                        reference_bins,
                        config["nominalHz"],
                        config["searchHalfWidthHz"],
                        config["bandHalfWidthHz"],
                    )
                    if analyzed is None:
                        continue
                    analyzed["file"] = row.file
                    analyzed["blockIndex"] = block_index + 1
                    channel_segments[channel].append(analyzed)

        record = {
            "caliberId": caliber,
            "enabled": True,
            "referenceConfig": config,
            "sourceFiles": source_files,
            "channels": {},
        }
        for channel in (0, 1):
            segments = channel_segments[channel]
            if not segments:
                raise ValueError(f"{folder} channel {channel + 1} has no valid TSA blocks")
            for segment_index, segment in enumerate(segments, 1):
                segment["segmentIndex"] = segment_index

            average_rms_median = float(np.median([item["averageRms"] for item in segments]))
            residual_rms_median = float(np.median([item["residualRms"] for item in segments]))
            signal_rms_median = float(np.median([item["signalRmsMv"] for item in segments]))
            synchronous_median = float(np.median([item["synchronousPct"] for item in segments]))
            frequency_median = float(np.median([item["frequencyHz"] for item in segments]))
            cycles_median = int(round(float(np.median([item["cycles"] for item in segments]))))
            reference_power_median = np.median(
                np.vstack([item["referencePower"] for item in segments]),
                axis=0,
            )
            reference_spectrum_db = 10 * np.log10(
                np.maximum(reference_power_median, 1e-30)
            )

            representative_index = min(
                range(len(segments)),
                key=lambda idx: (
                    abs(segments[idx]["synchronousPct"] - synchronous_median),
                    abs(segments[idx]["averageRms"] - average_rms_median),
                ),
            )
            representative = segments[representative_index]
            segment_metrics = [
                {
                    "segmentIndex": item["segmentIndex"],
                    "file": item["file"],
                    "frequencyHz": finite(item["frequencyHz"]),
                    "cycles": int(item["cycles"]),
                    "averageRmsMv": finite(item["averageRms"]),
                    "residualRmsMvOverall": finite(item["residualRms"]),
                    "signalRmsMv": finite(item["signalRmsMv"]),
                    "synchronousPct": finite(item["synchronousPct"]),
                }
                for item in segments
            ]

            record["channels"][f"ch{channel + 1}"] = {
                "reference": {
                    "referenceNominalHz": config["nominalHz"],
                    "referenceSearchHalfWidthHz": config["searchHalfWidthHz"],
                    "referenceBandHalfWidthHz": config["bandHalfWidthHz"],
                    "referenceLabel": config["label"],
                    "referenceNote": config.get("note", ""),
                    "referenceSpectrumStartHz": finite(spectrum_start_hz),
                    "referenceSpectrumEndHz": finite(spectrum_end_hz),
                    "referenceSpectrumStepHz": finite(frequency_step),
                    "frequencyHz": finite(frequency_median),
                    "cycles": cycles_median,
                    "averageMv": [finite(value) for value in representative["average"]],
                    "residualRmsMv": [
                        finite(value) for value in representative["residualRmsPhase"]
                    ],
                    "residualRmsByCycleMv": [
                        finite(value) for value in representative["residualRmsByCycle"]
                    ],
                    "sampleCycles": [
                        {
                            "cycleIndex": int(sample["cycleIndex"]),
                            "residualMv": [finite(value) for value in sample["residualMv"]],
                        }
                        for sample in representative["sampleCycles"]
                    ],
                    "referenceSpectrumDb": [
                        finite(value) for value in reference_spectrum_db
                    ],
                    "averageRmsMv": finite(average_rms_median),
                    "residualRmsMvOverall": finite(residual_rms_median),
                    "signalRmsMv": finite(signal_rms_median),
                    "synchronousPct": finite(synchronous_median),
                    "segmentsUsed": len(segments),
                    "representative": {
                        "segmentIndex": int(representative["segmentIndex"]),
                        "file": representative["file"],
                        "frequencyHz": finite(representative["frequencyHz"]),
                        "cycles": int(representative["cycles"]),
                        "averageRmsMv": finite(representative["averageRms"]),
                        "residualRmsMvOverall": finite(representative["residualRms"]),
                        "signalRmsMv": finite(representative["signalRmsMv"]),
                        "synchronousPct": finite(representative["synchronousPct"]),
                    },
                    "segmentMetrics": segment_metrics,
                },
            }
        result[folder] = record
        print(
            f"processed TSA {index}/{meta['folder'].nunique()} {folder} "
            f"ref={config['label']} complete10s={len(source_files)} "
            f"elapsed={time.time() - started:.1f}s",
            flush=True,
        )

    OUTPUT.write_text(
        "window.VALVE_TSA = "
        + json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        + ";\n",
        encoding="utf-8",
    )
    print(f"Wrote {OUTPUT} ({OUTPUT.stat().st_size / 1024:.1f} KiB)")


if __name__ == "__main__":
    main()
