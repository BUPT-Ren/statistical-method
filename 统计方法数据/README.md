# 统计方法中间数据

本目录保存网页统计和可视化生成脚本使用的 7 个中间 CSV 文件。

原始采集数据位于项目根目录：

```text
东阀第三次测试-噪音环境测试/
```

本目录中的 CSV 是从原始 91 个 CSV 按会话、1 秒窗口和 1 kHz 频带预先汇总得到的中间表；它们不是原始测量数据。

## 文件说明

| 文件 | 内容 | 主要用途 |
|---|---|---|
| `valve_third_basic_features.csv` | 每个 CSV 分块的时长、均值、RMS、峰值、峰度和通道统计 | `web/build_data.py` |
| `valve_third_session_meta.csv` | 91 个分块按 `Save start time` 排序后的会话、开始/结束时间、时长和断档 | `build_data.py`、`build_plotdata.py`、`build_psdword.py`、`build_tsa.py`、`build_waveforms.py` |
| `valve_third_segment_spectral_features.csv` | 1 秒窗口的原始谱特征中间表 | 清洗生成 `valve_third_segment_features_clean.csv` 的上游数据 |
| `valve_third_segment_features_clean.csv` | 清洗后的 1 秒窗口频带功率、占比、RMS 和峰度 | `web/build_data.py` |
| `valve_third_session_spectral_features.csv` | 每个会话的 1 秒窗口统计中位数/均值和污染窗口计数 | `web/build_data.py` |
| `valve_third_segment_grid_power.csv` | 每个 1 秒窗口在 26 个 1 kHz 振动频带上的功率 | `build_data.py`、`build_plotdata.py` |
| `valve_third_session_grid.csv` | 每个会话 1 kHz 分带功率/占比的中位数和均值 | `web/build_data.py` |

## 数据路径优先级

`web/build_*.py` 脚本已经改为优先读取本目录；如果本目录不存在，才回退到系统临时目录：

```text
项目根目录/统计方法数据/
```

## 重新生成网页数据

在项目根目录运行：

```powershell
python web\build_data.py
python web\build_waveforms.py
python web\build_plotdata.py
python web\build_psdword.py
python web\build_tsa.py
```

其中 `build_psdword.py`、`build_tsa.py` 和 `build_waveforms.py` 仍会直接读取 `东阀第三次测试-噪音环境测试/` 中的原始 CSV，本目录为它们提供会话时间顺序和分块元数据。

