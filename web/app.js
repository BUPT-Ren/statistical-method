(() => {
  "use strict";

  const DATA = window.VALVE_DATA;
  if (!DATA) {
    document.body.innerHTML =
      '<main class="page-shell"><section class="panel">数据文件加载失败，请确认 data.js 与 index.html 位于同一目录。</section></main>';
    return;
  }

  const SVG_NS = "http://www.w3.org/2000/svg";
  const CALIBER_ORDER = DATA.calibers.map((item) => item.id);
  const FEATURE_BY_ID = new Map(DATA.features.map((item) => [item.id, item]));
  const SESSION_BY_ID = new Map(DATA.sessions.map((item) => [item.id, item]));
  const RANGE_BY_FEATURE = {
    low_0_100: [0, 100],
    mains_22_28: [22, 28],
    vib_2_3k: [2000, 3000],
    vib_3_4k: [3000, 4000],
    vib_1_3k: [1000, 3000],
    vib_13_25k: [13000, 25000],
  };

  const elements = {
    datasetStats: document.getElementById("datasetStats"),
    caliberSelect: document.getElementById("caliberSelect"),
    channelSelect: document.getElementById("channelSelect"),
    featureSelect: document.getElementById("featureSelect"),
    metricSelect: document.getElementById("metricSelect"),
    directionSelect: document.getElementById("directionSelect"),
    thresholdRange: document.getElementById("thresholdRange"),
    thresholdValue: document.getElementById("thresholdValue"),
    autoThresholdButton: document.getElementById("autoThresholdButton"),
    resetButton: document.getElementById("resetButton"),
    exportButton: document.getElementById("exportButton"),
    caliberNotice: document.getElementById("caliberNotice"),
    sessionCount: document.getElementById("sessionCount"),
    stateCounts: document.getElementById("stateCounts"),
    referenceValue: document.getElementById("referenceValue"),
    classificationValue: document.getElementById("classificationValue"),
    classificationFoot: document.getElementById("classificationFoot"),
    evidenceValue: document.getElementById("evidenceValue"),
    evidenceFoot: document.getElementById("evidenceFoot"),
    plainExplanation: document.getElementById("plainExplanation"),
    waveformGoodSelect: document.getElementById("waveformGoodSelect"),
    waveformBadSelect: document.getElementById("waveformBadSelect"),
    psdGoodSelect: document.getElementById("psdGoodSelect"),
    psdBadSelect: document.getElementById("psdBadSelect"),
    tsaGoodSelect: document.getElementById("tsaGoodSelect"),
    tsaBadSelect: document.getElementById("tsaBadSelect"),
    waveform2sChart: document.getElementById("waveform2sChart"),
    waveform2sCaption: document.getElementById("waveform2sCaption"),
    psdChart: document.getElementById("psdChart"),
    psdCaption: document.getElementById("psdCaption"),
    psdCompareModeSelect: document.getElementById("psdCompareModeSelect"),
    tsaRawChart: document.getElementById("tsaRawChart"),
    tsaRawCaption: document.getElementById("tsaRawCaption"),
    tsaCrossChart: document.getElementById("tsaCrossChart"),
    tsaCrossCaption: document.getElementById("tsaCrossCaption"),
    tsaSessionChart: document.getElementById("tsaSessionChart"),
    tsaSessionCaption: document.getElementById("tsaSessionCaption"),
    sessionPowerHeatmapChart: document.getElementById("sessionPowerHeatmapChart"),
    sessionPowerHeatmapCaption: document.getElementById("sessionPowerHeatmapCaption"),
    sessionPowerCompareModeSelect: document.getElementById("sessionPowerCompareModeSelect"),
    sessionPowerGoodSelect: document.getElementById("sessionPowerGoodSelect"),
    sessionPowerBadSelect: document.getElementById("sessionPowerBadSelect"),
    lowPeakNotchChart: document.getElementById("lowPeakNotchChart"),
    lowPeakNotchCaption: document.getElementById("lowPeakNotchCaption"),
    windowHeatmapChart: document.getElementById("windowHeatmapChart"),
    windowHeatmapCaption: document.getElementById("windowHeatmapCaption"),
    sessionChart: document.getElementById("sessionChart"),
    sessionSelect: document.getElementById("sessionSelect"),
    windowChart: document.getElementById("windowChart"),
    windowCaption: document.getElementById("windowCaption"),
    windowSessionInfo: document.getElementById("windowSessionInfo"),
    spectrumChart: document.getElementById("spectrumChart"),
    spectrumCaption: document.getElementById("spectrumCaption"),
    windowScatterChart: document.getElementById("windowScatterChart"),
    windowScatterCaption: document.getElementById("windowScatterCaption"),
    heatmapChart: document.getElementById("heatmapChart"),
    heatmapCaption: document.getElementById("heatmapCaption"),
    migrationChart: document.getElementById("migrationChart"),
    migrationCaption: document.getElementById("migrationCaption"),
    waveformChart: document.getElementById("waveformChart"),
    waveformCaption: document.getElementById("waveformCaption"),
    sessionTableBody: document.getElementById("sessionTableBody"),
    chunkSummary: document.getElementById("chunkSummary"),
    chunkTableBody: document.getElementById("chunkTableBody"),
  };

  const defaults = {
    caliberId: "dn65_straight",
    channel: "ch1",
    featureId: "low_0_100",
    metric: "power",
    direction: "high",
    threshold: 0,
    sessionId: null,
    psdCompareMode: "pair",
    sessionPowerCompareMode: "group",
  };

  const state = {
    ...defaults,
    pairs: {
      waveform: { goodId: null, badId: null },
      psd: { goodId: null, badId: null },
      tsa: { goodId: null, badId: null },
      sessionPower: { goodId: null, badId: null },
    },
  };
  const PAIR_MODULES = ["waveform", "psd", "tsa", "sessionPower"];
  const PAIR_SELECT_MAP = {
    waveform: {
      good: elements.waveformGoodSelect,
      bad: elements.waveformBadSelect,
    },
    psd: {
      good: elements.psdGoodSelect,
      bad: elements.psdBadSelect,
    },
    tsa: {
      good: elements.tsaGoodSelect,
      bad: elements.tsaBadSelect,
    },
    sessionPower: {
      good: elements.sessionPowerGoodSelect,
      bad: elements.sessionPowerBadSelect,
    },
  };
  const customSelectControllers = new Map();

  function median(values) {
    const valuesSorted = values
      .filter((value) => Number.isFinite(value))
      .sort((a, b) => a - b);
    if (!valuesSorted.length) return null;
    const middle = Math.floor(valuesSorted.length / 2);
    return valuesSorted.length % 2
      ? valuesSorted[middle]
      : (valuesSorted[middle - 1] + valuesSorted[middle]) / 2;
  }

  function toDb(value, reference) {
    if (!Number.isFinite(value) || !Number.isFinite(reference) || value <= 0 || reference <= 0) {
      return null;
    }
    return 10 * Math.log10(value / reference);
  }

  function clamp(value, minimum, maximum) {
    return Math.min(maximum, Math.max(minimum, value));
  }

  function formatDb(value) {
    if (!Number.isFinite(value)) return "—";
    const prefix = value > 0 ? "+" : "";
    return `${prefix}${value.toFixed(1)} dB`;
  }

  function formatValue(value, metric) {
    if (!Number.isFinite(value)) return "—";
    if (metric === "ratio") return `${(value * 100).toFixed(4)}%`;
    if (value === 0) return "0";
    if (Math.abs(value) < 0.001 || Math.abs(value) >= 1000) {
      return `${value.toExponential(3)} V²`;
    }
    return `${value.toPrecision(4)} V²`;
  }

  function formatDuration(seconds) {
    if (!Number.isFinite(seconds)) return "—";
    return `${seconds.toFixed(1)} s`;
  }

  function formatGap(seconds) {
    if (!Number.isFinite(seconds)) return "—";
    return `${seconds.toFixed(1)} s`;
  }

  function formatBoundary(value) {
    const normalized = Math.abs(value) < 1e-9 ? 0 : Number(value.toFixed(2));
    return `${normalized > 0 ? "+" : ""}${normalized}`;
  }

  function metricKey(metric) {
    return metric === "power" ? "power_med" : "ratio_med";
  }

  function metricMeanKey(metric) {
    return metric === "power" ? "power_mean" : "ratio_mean";
  }

  function featureValue(session, channel, featureId, metric) {
    const record = session.features?.[channel]?.[featureId];
    return record ? record[metricKey(metric)] : null;
  }

  function selectedSessions() {
    return DATA.sessions.filter((session) => session.caliberId === state.caliberId);
  }

  function updateDirectionFromData() {
    const sessions = selectedSessions();
    const good = sessions.filter((item) => item.state === "Good");
    const bad = sessions.filter((item) => item.state === "Bad");
    const goodMedian = median(
      good.map((item) => featureValue(item, state.channel, state.featureId, state.metric)),
    );
    const badMedian = median(
      bad.map((item) => featureValue(item, state.channel, state.featureId, state.metric)),
    );
    if (Number.isFinite(goodMedian) && Number.isFinite(badMedian)) {
      state.direction = badMedian >= goodMedian ? "high" : "low";
      elements.directionSelect.value = state.direction;
    }
  }

  function evidenceFor(rows) {
    const good = rows.filter((item) => item.session.state === "Good");
    const bad = rows.filter((item) => item.session.state === "Bad");
    if (!good.length || !bad.length) {
      return {
        label: "无法评价",
        foot: "缺少 Good 或 Bad 会话",
        goodValues: [],
        badValues: [],
        coverage: 0,
      };
    }

    const goodValues = good.map((item) => item.value).filter(Number.isFinite);
    const badValues = bad.map((item) => item.value).filter(Number.isFinite);
    const goodMin = Math.min(...goodValues);
    const goodMax = Math.max(...goodValues);

    let coverage;
    let signedGap;
    if (state.direction === "high") {
      coverage = badValues.filter((value) => value > goodMax).length;
      signedGap = toDb(Math.min(...badValues), goodMax);
    } else {
      coverage = badValues.filter((value) => value < goodMin).length;
      signedGap = toDb(goodMin, Math.max(...badValues));
    }

    const complete = coverage === badValues.length && signedGap > 0;
    const label = complete ? "本批全部分开" : coverage ? "部分分开" : "未分开";
    const foot = `${coverage}/${badValues.length} 个 Bad 会话在 Good 范围之外，最近间隔 ${
      Number.isFinite(signedGap) ? formatDb(signedGap) : "—"
    }`;
    return { label, foot, goodValues, badValues, coverage, signedGap };
  }

  function currentRows() {
    const sessions = selectedSessions();
    const goodReference = median(
      sessions
        .filter((item) => item.state === "Good")
        .map((item) => featureValue(item, state.channel, state.featureId, state.metric)),
    );

    return sessions.map((session) => {
      const value = featureValue(session, state.channel, state.featureId, state.metric);
      const relativeDb = toDb(value, goodReference);
      const predictedBad = Number.isFinite(relativeDb)
        ? state.direction === "high"
          ? relativeDb > state.threshold
          : relativeDb < state.threshold
        : false;
      return { session, value, relativeDb, predictedBad, goodReference };
    });
  }

  function classify(rows) {
    let tp = 0;
    let fp = 0;
    let tn = 0;
    let fn = 0;
    for (const row of rows) {
      const actualBad = row.session.state === "Bad";
      if (actualBad && row.predictedBad) tp += 1;
      else if (!actualBad && row.predictedBad) fp += 1;
      else if (!actualBad && !row.predictedBad) tn += 1;
      else fn += 1;
    }
    return { tp, fp, tn, fn };
  }

  function updateDirectionControl() {
    elements.directionSelect.value = state.direction;
  }

  function updateThresholdControl() {
    elements.thresholdRange.value = String(state.threshold);
    elements.thresholdValue.textContent = formatDb(state.threshold);
  }

  function option(value, text, selected = false) {
    const element = document.createElement("option");
    element.value = value;
    element.textContent = text;
    element.selected = selected;
    return element;
  }

  function populateControls() {
    elements.caliberSelect.replaceChildren(
      ...DATA.calibers.map((item) => option(item.id, item.label, item.id === state.caliberId)),
    );

    const groups = new Map();
    for (const feature of DATA.features) {
      if (!groups.has(feature.group)) groups.set(feature.group, []);
      groups.get(feature.group).push(feature);
    }
    const fragments = [];
    for (const [groupName, features] of groups) {
      const group = document.createElement("optgroup");
      group.label = groupName;
      for (const feature of features) {
        group.append(option(feature.id, feature.label, feature.id === state.featureId));
      }
      fragments.push(group);
    }
    elements.featureSelect.replaceChildren(...fragments);
    elements.channelSelect.value = state.channel;
    elements.metricSelect.value = state.metric;
    elements.psdCompareModeSelect.value = state.psdCompareMode;
    elements.sessionPowerCompareModeSelect.value = state.sessionPowerCompareMode;
    updateDirectionControl();
    updateThresholdControl();
  }

  function enhanceSelect(selectElement) {
    if (customSelectControllers.has(selectElement)) return customSelectControllers.get(selectElement);

    const wrapper = document.createElement("div");
    wrapper.className = "custom-select";
    selectElement.parentNode.insertBefore(wrapper, selectElement);
    wrapper.append(selectElement);

    selectElement.classList.add("native-select");
    selectElement.hidden = true;
    selectElement.tabIndex = -1;

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "custom-select-trigger";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.innerHTML =
      '<span class="custom-select-value"></span><span class="custom-select-chevron" aria-hidden="true"></span>';

    const menu = document.createElement("div");
    menu.className = "custom-select-menu";
    menu.setAttribute("role", "listbox");
    menu.hidden = true;

    wrapper.append(trigger, menu);

    const fieldLabel =
      selectElement.closest("label")?.querySelector(":scope > span")?.textContent?.trim() ||
      "选择";
    trigger.setAttribute("aria-label", fieldLabel);
    menu.setAttribute("aria-label", fieldLabel);

    let optionButtons = [];

    function sync() {
      trigger.disabled = selectElement.disabled;
      wrapper.classList.toggle("is-disabled", selectElement.disabled);
      if (selectElement.disabled && !menu.hidden) close(false);
      const selected = selectElement.selectedOptions[0];
      trigger.querySelector(".custom-select-value").textContent = selected?.textContent || "请选择";
      menu.replaceChildren();
      optionButtons = [];
      let previousGroup = null;

      for (const optionElement of selectElement.options) {
        const groupName =
          optionElement.parentElement?.tagName === "OPTGROUP"
            ? optionElement.parentElement.label
            : null;
        if (groupName && groupName !== previousGroup) {
          const groupLabel = document.createElement("div");
          groupLabel.className = "custom-select-group";
          groupLabel.textContent = groupName;
          menu.append(groupLabel);
        }
        previousGroup = groupName;

        const button = document.createElement("button");
        button.type = "button";
        button.className = "custom-select-option";
        button.setAttribute("role", "option");
        button.setAttribute("aria-selected", String(optionElement.selected));
        button.dataset.index = String(optionElement.index);
        button.innerHTML = `<span>${escapeHtml(optionElement.textContent)}</span><span class="custom-select-check" aria-hidden="true"></span>`;
        if (optionElement.selected) button.classList.add("is-selected");
        button.addEventListener("click", () => {
          selectElement.selectedIndex = optionElement.index;
          sync();
          close(false);
          selectElement.dispatchEvent(new Event("change", { bubbles: true }));
          trigger.focus();
        });
        menu.append(button);
        optionButtons.push(button);
      }
    }

    function open(direction = "selected") {
      if (selectElement.disabled) return;
      sync();
      menu.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      wrapper.classList.add("is-open");
      const selectedButton = optionButtons.find((item) => item.classList.contains("is-selected"));
      const target =
        direction === "first"
          ? optionButtons[0]
          : direction === "last"
            ? optionButtons.at(-1)
            : selectedButton || optionButtons[0];
      window.requestAnimationFrame(() => target?.focus());
    }

    function close(returnFocus = false) {
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      wrapper.classList.remove("is-open");
      if (returnFocus) trigger.focus();
    }

    trigger.addEventListener("click", () => {
      if (menu.hidden) open();
      else close();
    });

    trigger.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        open(event.key === "ArrowDown" ? "selected" : "last");
      } else if (event.key === "Escape") {
        close();
      }
    });

    menu.addEventListener("keydown", (event) => {
      const index = optionButtons.indexOf(document.activeElement);
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      } else if (event.key === "Tab") {
        close();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const delta = event.key === "ArrowDown" ? 1 : -1;
        optionButtons[clamp(index + delta, 0, optionButtons.length - 1)]?.focus();
      } else if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        optionButtons[event.key === "Home" ? 0 : optionButtons.length - 1]?.focus();
      } else if ((event.key === "Enter" || event.key === " ") && index >= 0) {
        event.preventDefault();
        optionButtons[index].click();
      }
    });

    document.addEventListener("pointerdown", (event) => {
      if (!menu.hidden && !wrapper.contains(event.target)) close();
    });

    selectElement.addEventListener("change", sync);
    new MutationObserver(sync).observe(selectElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["selected", "label", "disabled"],
    });

    const controller = { select: selectElement, trigger, menu, sync, close };
    customSelectControllers.set(selectElement, controller);
    sync();
    return controller;
  }

  function enhanceAllSelects() {
    document
      .querySelectorAll(".control-grid select, .inline-field select")
      .forEach((selectElement) => enhanceSelect(selectElement));
  }

  function syncCustomSelects() {
    for (const controller of customSelectControllers.values()) controller.sync();
  }

  function ensureSelectedSession(sessions) {
    const valid = sessions.some((item) => item.id === state.sessionId);
    if (!valid) {
      state.sessionId =
        sessions.find((item) => item.state === "Bad")?.id ||
        sessions[0]?.id ||
        null;
    }
  }

  function renderSummary(rows, evidence) {
    const goodCount = rows.filter((row) => row.session.state === "Good").length;
    const badCount = rows.length - goodCount;
    const confusion = classify(rows);
    const correct = confusion.tp + confusion.tn;

    elements.sessionCount.textContent = String(rows.length);
    elements.stateCounts.textContent = `Good ${goodCount} · Bad ${badCount}`;
    elements.referenceValue.textContent = formatValue(
      rows[0]?.goodReference,
      state.metric,
    );
    elements.classificationValue.textContent = `${correct}/${rows.length}`;
    elements.classificationFoot.textContent = `判对 Bad ${confusion.tp} · 误报 Good ${confusion.fp} · 漏判 Bad ${confusion.fn} · 判对 Good ${confusion.tn}`;
    elements.evidenceValue.textContent = evidence.label;
    elements.evidenceFoot.textContent = evidence.foot;
  }

  function renderPlainExplanation(rows, evidence) {
    const session = rows[0]?.session;
    if (!session) {
      elements.plainExplanation.textContent = "当前口径没有可分析的会话。";
      return;
    }

    const feature = FEATURE_BY_ID.get(state.featureId);
    const channelLabel = state.channel === "ch1" ? "CH1 / AIN1" : "CH2 / AIN2";
    const metricLabel =
      state.metric === "power" ? "频带能量（绝对功率）" : "频带能量占 0–25.6 kHz 振动总功率的比例";
    const directionLabel =
      state.direction === "high" ? "高于阈值判为 Bad" : "低于阈值判为 Bad";
    const goodCount = rows.filter((row) => row.session.state === "Good").length;
    const badCount = rows.filter((row) => row.session.state === "Bad").length;

    let resultText;
    if (!badCount) {
      resultText = "这个口径没有 Bad 会话，因此只能看基线，不能判断能不能区分泄漏。";
    } else if (!goodCount) {
      resultText = "这个口径没有 Good 会话，无法建立正常状态基线。";
    } else if (evidence.label === "本批全部分开") {
      resultText = `全部 ${badCount} 个 Bad 会话都在 Good 范围外，只能说明当前批次可以分开；仍需要用新阀门重新验证。`;
    } else if (evidence.coverage > 0) {
      resultText = `${badCount} 个 Bad 会话中有 ${evidence.coverage} 个落在 Good 范围外，仍有 ${
        badCount - evidence.coverage
      } 个与 Good 重叠，所以只能算“部分分开”，不能作为可靠判别规律。`;
    } else {
      resultText = "Bad 会话全部落在 Good 范围内，当前指标没有形成可用分离。";
    }

    const caveats = [];
    const allFlags = rows.flatMap((row) => row.session.flags);
    if (goodCount === 1) caveats.push("只有 1 个 Good 会话，无法估计误报率");
    if (allFlags.some((flag) => flag.includes("未水检"))) {
      caveats.push("Good 未水检，状态标签未确认");
    }
    if (allFlags.some((flag) => flag.includes("推车"))) {
      caveats.push("包含推车干扰污染");
    }

    elements.plainExplanation.innerHTML = `
      <strong>现在查看：</strong>${escapeHtml(session.caliber)}，${escapeHtml(channelLabel)}，
      ${escapeHtml(feature.label)}，${escapeHtml(metricLabel)}。
      Good 的典型值是 <strong>${escapeHtml(formatValue(rows[0].goodReference, state.metric))}</strong>。
      当前方向为“${escapeHtml(directionLabel)}”，阈值是 ${escapeHtml(formatDb(state.threshold))}。
      ${escapeHtml(resultText)}
      ${caveats.length ? `<br><strong>需要注意：</strong>${escapeHtml(caveats.join("；"))}。` : ""}
    `;
  }

  function svgElement(name, attributes = {}, text = null) {
    const element = document.createElementNS(SVG_NS, name);
    for (const [key, value] of Object.entries(attributes)) {
      if (value !== null && value !== undefined) element.setAttribute(key, String(value));
    }
    if (text !== null) element.textContent = text;
    return element;
  }

  function chartSvg(container, width, height, title, description) {
    container.replaceChildren();
    const svg = svgElement("svg", {
      viewBox: `0 0 ${width} ${height}`,
      role: "img",
      "aria-label": description || title,
    });
    svg.append(svgElement("title", {}, title));
    if (description) svg.append(svgElement("desc", {}, description));
    container.append(svg);
    return svg;
  }

  function inverseLinear(pixel, start, end, minimum, maximum) {
    const span = end - start;
    const ratio = Math.abs(span) < 1e-9 ? 0 : clamp((pixel - start) / span, 0, 1);
    return minimum + ratio * (maximum - minimum);
  }

  function inverseLog(pixel, start, end, minimumLog, maximumLog) {
    const ratio = clamp((pixel - start) / Math.max(1e-9, end - start), 0, 1);
    return 10 ** (minimumLog + ratio * (maximumLog - minimumLog));
  }

  function setCoordinateConfig(container, config) {
    container._coordConfig = config;
  }

  function ensureCoordinateOverlay(container) {
    let overlay = [...container.children].find((child) =>
      child.classList.contains("coord-overlay"),
    );
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.className = "coord-overlay";
    overlay.innerHTML = `
      <div class="coord-reference-x"></div>
      <div class="coord-reference-y"></div>
      <div class="coord-tooltip" role="status"></div>
    `;
    container.append(overlay);
    return overlay;
  }

  function hideCoordinateOverlay(container) {
    const overlay = [...container.children].find((child) =>
      child.classList.contains("coord-overlay"),
    );
    if (overlay) overlay.classList.remove("is-visible");
  }

  function installCoordinateTracker(container) {
    if (container._coordTrackerInstalled) return;
    container._coordTrackerInstalled = true;
    container.addEventListener("pointermove", (event) => {
      const svg = container.querySelector("svg");
      const config = container._coordConfig;
      if (!svg || !config) return;
      const svgRect = svg.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      const viewBox = (svg.getAttribute("viewBox") || "0 0 900 400").split(/\s+/).map(Number);
      const viewWidth = viewBox[2] || 900;
      const viewHeight = viewBox[3] || 400;
      const svgX = ((event.clientX - svgRect.left) / svgRect.width) * viewWidth;
      const svgY = ((event.clientY - svgRect.top) / svgRect.height) * viewHeight;
      const regions = config.regions || [config];
      const region = regions.find(
        (item) =>
          svgX >= item.left &&
          svgX <= item.right &&
          svgY >= item.top &&
          svgY <= item.bottom,
      );
      if (!region) {
        hideCoordinateOverlay(container);
        return;
      }

      const overlay = ensureCoordinateOverlay(container);
      overlay.classList.add("is-visible");
      const svgLeft = svgRect.left - containerRect.left;
      const svgTop = svgRect.top - containerRect.top;
      const pointerLeft = svgLeft + (svgX / viewWidth) * svgRect.width;
      const pointerTop = svgTop + (svgY / viewHeight) * svgRect.height;
      const regionLeft = svgLeft + (region.left / viewWidth) * svgRect.width;
      const regionRight = svgLeft + (region.right / viewWidth) * svgRect.width;
      const regionTop = svgTop + (region.top / viewHeight) * svgRect.height;
      const regionBottom = svgTop + (region.bottom / viewHeight) * svgRect.height;
      const vertical = overlay.querySelector(".coord-reference-x");
      const horizontal = overlay.querySelector(".coord-reference-y");
      vertical.style.left = `${pointerLeft}px`;
      vertical.style.top = `${regionTop}px`;
      vertical.style.height = `${Math.max(0, regionBottom - regionTop)}px`;
      horizontal.style.top = `${pointerTop}px`;
      horizontal.style.left = `${regionLeft}px`;
      horizontal.style.width = `${Math.max(0, regionRight - regionLeft)}px`;

      const tooltip = overlay.querySelector(".coord-tooltip");
      tooltip.replaceChildren();
      const title = document.createElement("div");
      title.className = "coord-tooltip-title";
      title.textContent = region.title || config.title || "坐标";
      tooltip.append(title);
      const rows = [
        [region.xLabel || "X", region.x ? region.x(svgX) : "—"],
        [region.yLabel || "Y", region.y ? region.y(svgY, svgX) : "—"],
      ];
      if (region.extra) rows.push(...region.extra(svgX, svgY));
      for (const [label, value] of rows) {
        const row = document.createElement("div");
        row.className = "coord-tooltip-row";
        const labelNode = document.createElement("span");
        labelNode.className = "coord-tooltip-label";
        labelNode.textContent = label;
        const valueNode = document.createElement("span");
        valueNode.className = "coord-tooltip-value";
        valueNode.textContent = value;
        row.append(labelNode, valueNode);
        tooltip.append(row);
      }
      const tooltipWidth = tooltip.offsetWidth || 170;
      const tooltipHeight = tooltip.offsetHeight || 70;
      let left = pointerLeft + 12;
      if (left + tooltipWidth > containerRect.width - 4) left = pointerLeft - tooltipWidth - 12;
      let top = pointerTop + 12;
      if (top + tooltipHeight > containerRect.height - 4) top = pointerTop - tooltipHeight - 12;
      tooltip.style.left = `${Math.max(4, left)}px`;
      tooltip.style.top = `${Math.max(4, top)}px`;
    });
    container.addEventListener("pointerleave", () => hideCoordinateOverlay(container));
  }

  function appendAxisText(svg, x, y, text, anchor = "middle") {
    svg.append(svgElement("text", { x, y, "text-anchor": anchor }, text));
  }

  function renderSessionChart(rows) {
    const container = elements.sessionChart;
    const finiteValues = rows
      .map((row) => row.relativeDb)
      .filter(Number.isFinite)
      .concat([0, state.threshold]);
    if (!finiteValues.length) {
      container.innerHTML = '<div class="chart-empty">当前口径没有可显示的 Good/Bad 值。</div>';
      return;
    }

    const width = Math.max(360, container.clientWidth || 780);
    const rowHeight = 43;
    const height = 64 + rows.length * rowHeight + 34;
    const margin = {
      top: 48,
      right: 58,
      bottom: 34,
      left: width < 520 ? 62 : Math.min(118, width * 0.17),
    };
    const plotWidth = width - margin.left - margin.right;
    let minimum = Math.min(-10, ...finiteValues);
    let maximum = Math.max(10, ...finiteValues);
    minimum = Math.floor(minimum / 10) * 10;
    maximum = Math.ceil(maximum / 10) * 10;
    if (maximum - minimum < 20) maximum = minimum + 20;

    const x = (value) =>
      margin.left + ((value - minimum) / (maximum - minimum)) * plotWidth;
    const zeroX = x(0);
    const svg = chartSvg(
      container,
      width,
      height,
      "每次采集相对 Good 基线的功率差",
      "绿色为 Good，红色为 Bad。虚线表示当前判别阈值。",
    );

    const step = maximum - minimum > 60 ? 20 : maximum - minimum > 30 ? 10 : 5;
    for (let tick = Math.ceil(minimum / step) * step; tick <= maximum; tick += step) {
      const tickX = x(tick);
      svg.append(
        svgElement("line", {
          x1: tickX,
          y1: margin.top - 18,
          x2: tickX,
          y2: height - margin.bottom,
          class: tick === 0 ? "zero-line" : "grid-line",
        }),
      );
      appendAxisText(svg, tickX, height - 10, `${tick > 0 ? "+" : ""}${tick}`);
    }

    const thresholdX = x(state.threshold);
    svg.append(
      svgElement("line", {
        x1: thresholdX,
        y1: margin.top - 18,
        x2: thresholdX,
        y2: height - margin.bottom,
        class: "threshold-line",
      }),
    );
    appendAxisText(
      svg,
      clamp(thresholdX, margin.left + 45, width - margin.right - 45),
      margin.top - 25,
      `阈值 ${formatDb(state.threshold)}`,
    );

    rows.forEach((row, index) => {
      const centerY = margin.top + index * rowHeight + rowHeight / 2;
      const value = Number.isFinite(row.relativeDb) ? row.relativeDb : 0;
      const valueX = x(value);
      const barX = Math.min(zeroX, valueX);
      const barWidth = Math.max(2, Math.abs(valueX - zeroX));
      const barClass = row.session.state === "Good" ? "good-bar" : "bad-bar";

      appendAxisText(
        svg,
        margin.left - 12,
        centerY + 4,
        width < 520 ? row.session.short : `${row.session.short} · ${row.session.state}`,
        "end",
      );
      const bar = svgElement("rect", {
        x: barX,
        y: centerY - 10,
        width: barWidth,
        height: 20,
        rx: 4,
        class: barClass,
        "aria-label": `${row.session.short} ${formatDb(row.relativeDb)}`,
      });
      bar.append(
        svgElement(
          "title",
          {},
          `${row.session.short}（${row.session.state}）：${formatDb(row.relativeDb)}；预测为${
            row.predictedBad ? "Bad" : "Good"
          }`,
        ),
      );
      svg.append(bar);

      const predictedCorrect = row.predictedBad === (row.session.state === "Bad");
      if (!predictedCorrect) {
        svg.append(
          svgElement("circle", {
            cx: valueX + (value >= 0 ? 9 : -9),
            cy: centerY,
            r: 4,
            fill: "none",
            stroke: "var(--warn)",
            "stroke-width": 2,
          }),
        );
      }
      appendAxisText(
        svg,
        width - 3,
        centerY + 4,
        Number.isFinite(row.relativeDb) ? `${value > 0 ? "+" : ""}${value.toFixed(1)}` : "—",
        "end",
      );
    });

    const axisY = height - margin.bottom;
    svg.append(
      svgElement("line", {
        x1: margin.left,
        y1: axisY,
        x2: width - margin.right,
        y2: axisY,
        class: "axis-line",
      }),
    );
    setCoordinateConfig(container, {
      title: "当前会话比较",
      regions: [
        {
          left: margin.left,
          right: width - margin.right,
          top: margin.top - rowHeight / 2,
          bottom: margin.top + rows.length * rowHeight,
          xLabel: "功率差",
          yLabel: "会话",
          x: (pixel) => formatDb(inverseLinear(pixel, margin.left, width - margin.right, minimum, maximum)),
          y: (pixel) => {
            const index = clamp(Math.floor((pixel - margin.top) / rowHeight), 0, rows.length - 1);
            return `${rows[index].session.short} · ${rows[index].session.state}`;
          },
        },
      ],
    });
  }

  function renderSessionSelect() {
    const sessions = selectedSessions();
    ensureSelectedSession(sessions);
    elements.sessionSelect.replaceChildren(
      ...sessions.map((session) =>
        option(session.id, `${session.short} · ${session.state}`, session.id === state.sessionId),
      ),
    );
  }

  function relativeWindowValues(rows) {
    const session = SESSION_BY_ID.get(state.sessionId);
    if (!session) return { session: null, values: [] };
    const series =
      DATA.windowSeries[session.id]?.features?.[`${state.channel}_${state.featureId}`];
    const raw = series?.[state.metric === "power" ? "power" : "ratio"] || [];
    const reference = rows[0]?.goodReference;
    return {
      session,
      values: raw.map((value) => toDb(value, reference)).filter(Number.isFinite),
    };
  }

  function renderWindowChart(rows) {
    const { session, values } = relativeWindowValues(rows);
    if (!session || !values.length) {
      elements.windowChart.innerHTML = '<div class="chart-empty">没有可显示的一秒窗口。</div>';
      elements.windowCaption.textContent = "";
      elements.windowSessionInfo.replaceChildren();
      return;
    }
    const segmentSeconds = DATA.windowSeries[session.id]?.segmentSeconds || [];
    const fullWindowCount = segmentSeconds.filter((value) => value >= 0.999).length;
    const shortWindowCount = segmentSeconds.length - fullWindowCount;
    const analyzedSeconds = segmentSeconds.reduce((sum, value) => sum + value, 0);
    const binCount = Math.min(18, Math.max(8, Math.ceil(Math.sqrt(values.length))));
    let minimum = Math.floor((Math.min(...values, state.threshold) - 5) / 10) * 10;
    let maximum = Math.ceil((Math.max(...values, state.threshold) + 5) / 10) * 10;
    if (maximum - minimum < 12) {
      minimum -= 4;
      maximum += 4;
    }
    const binWidth = (maximum - minimum) / binCount;
    const shortestShort = segmentSeconds
      .filter((value) => value < 0.999)
      .sort((a, b) => a - b)[0];
    const sessionInfo = [
      ["当前会话", `${session.short} · ${session.state}`],
      ["有效采集时长", formatDuration(session.duration)],
      ["统计窗口", `${segmentSeconds.length} 个`],
      ["直方图分箱", `${binCount} 个区间 · 每箱 ${binWidth.toFixed(2)} dB`],
      ["窗口构成", `完整 1 s ${fullWindowCount} 个${shortWindowCount ? ` + 短窗 ${shortWindowCount} 个` : ""}`],
      ["窗口覆盖时长", formatDuration(analyzedSeconds)],
      ["最大文件切换间隔", formatGap(session.maxGap)],
    ];
    if (Number.isFinite(shortestShort)) {
      sessionInfo.push(["最短短窗", formatDuration(shortestShort)]);
    }
    elements.windowSessionInfo.replaceChildren(
      ...sessionInfo.map(([label, value]) => {
        const item = document.createElement("div");
        item.className = "session-info-item";
        const labelNode = document.createElement("span");
        labelNode.textContent = label;
        const valueNode = document.createElement("strong");
        valueNode.textContent = value;
        item.append(labelNode, valueNode);
        return item;
      }),
    );

    const width = Math.max(320, elements.windowChart.clientWidth || 420);
    const height = 320;
    const margin = { top: 30, right: 24, bottom: 76, left: 52 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;

    const counts = Array(binCount).fill(0);
    values.forEach((value) => {
      const index = clamp(
        Math.floor(((value - minimum) / (maximum - minimum)) * binCount),
        0,
        binCount - 1,
      );
      counts[index] += 1;
    });
    const maxCount = Math.max(...counts, 1);
    const svg = chartSvg(
      elements.windowChart,
      width,
      height,
      `${session.short} 的逐秒功率分布`,
      "柱体统计一秒窗口相对 Good 基线的分贝值，虚线为当前阈值。",
    );

    const x = (value) => margin.left + ((value - minimum) / (maximum - minimum)) * plotWidth;
    const y = (count) => margin.top + plotHeight - (count / maxCount) * plotHeight;
    const barWidth = plotWidth / binCount;
    for (let index = 0; index <= binCount; index += 1) {
      const boundary = minimum + index * binWidth;
      const tickX = x(boundary);
      if (index > 0 && index < binCount) {
        svg.append(
          svgElement("line", {
            x1: tickX,
            y1: margin.top,
            x2: tickX,
            y2: margin.top + plotHeight,
            class: "grid-line",
          }),
        );
      }
      const label = formatBoundary(boundary);
      const anchor = index === 0 ? "start" : index === binCount ? "end" : "middle";
      const compactTicks = width < 430;
      const labelY = height - (compactTicks && index % 2 === 1 ? 28 : 44);
      svg.append(
        svgElement(
          "text",
          {
            x: tickX,
            y: labelY,
            "text-anchor": anchor,
            "font-size": 10.5,
          },
          label,
        ),
      );
    }

    const thresholdX = x(state.threshold);
    svg.append(
      svgElement("line", {
        x1: thresholdX,
        y1: margin.top,
        x2: thresholdX,
        y2: margin.top + plotHeight,
        class: "threshold-line",
      }),
    );

    counts.forEach((count, index) => {
      if (!count) return;
      const barX = margin.left + index * barWidth + 2;
      const lower = minimum + index * binWidth;
      const upper = lower + binWidth;
      const bar = svgElement("rect", {
        x: barX,
        y: y(count),
        width: Math.max(2, barWidth - 4),
        height: margin.top + plotHeight - y(count),
        rx: 3,
        class: session.state === "Good" ? "good-bar" : "bad-bar",
      });
      bar.append(
        svgElement("title", {}, `区间 [${formatBoundary(lower)}, ${formatBoundary(upper)})：${count} 个窗口`),
      );
      svg.append(bar);
      appendAxisText(svg, barX + Math.max(2, barWidth - 4) / 2, y(count) - 4, String(count));
    });

    appendAxisText(svg, margin.left - 10, margin.top + 4, String(maxCount), "end");
    appendAxisText(svg, margin.left - 10, margin.top + plotHeight + 4, "0", "end");
    appendAxisText(svg, margin.left + plotWidth / 2, height - 7, "相对 Good 基线（dB）");
    const occupied = counts
      .map((count, index) => ({
        count,
        lower: minimum + index * binWidth,
        upper: minimum + (index + 1) * binWidth,
      }))
      .filter((item) => item.count > 0)
      .map((item) => `[${formatBoundary(item.lower)}, ${formatBoundary(item.upper)}) ${item.count} 个`)
      .join("；");
    elements.windowCaption.textContent = `${session.short}（${session.state}）的 ${
      values.length
    } 个统计窗口被分配到 ${binCount} 个等宽 dB 区间，每箱 ${binWidth.toFixed(2)} dB。非空区间：${occupied}。柱顶数字表示窗口数。中位数 ${formatDb(
      median(values),
    )}，阈值 ${formatDb(state.threshold)}。`;
    setCoordinateConfig(elements.windowChart, {
      title: `${session.short} 的逐秒窗口分布`,
      regions: [
        {
          left: margin.left,
          right: margin.left + plotWidth,
          top: margin.top,
          bottom: margin.top + plotHeight,
          xLabel: "功率差",
          yLabel: "窗口数",
          x: (pixel) => formatDb(inverseLinear(pixel, margin.left, margin.left + plotWidth, minimum, maximum)),
          y: (pixel) => `${Math.round(inverseLinear(pixel, margin.top + plotHeight, margin.top, 0, maxCount))} 个`,
        },
      ],
    });
  }

  function spectrumSeries(rows) {
    const good = rows.filter((row) => row.session.state === "Good");
    const bad = rows.filter((row) => row.session.state === "Bad");
    const first = rows[0]?.session;
    if (!first) return { good: [], bad: [] };
    const referenceSeries = DATA.spectrum[first.id]?.[state.channel]?.vibration || [];
    const frequencies = referenceSeries.map((point) => point[0]);

    const aggregate = (group) =>
      frequencies
        .map((frequency) => {
          const values = group
            .map((row) => DATA.spectrum[row.session.id]?.[state.channel]?.vibration)
            .filter(Boolean)
            .map((points) => points.find((point) => point[0] === frequency)?.[1])
            .filter((value) => Number.isFinite(value) && value > 0);
          return [frequency, median(values)];
        })
        .filter((point) => Number.isFinite(point[1]) && point[1] > 0);

    return { good: aggregate(good), bad: aggregate(bad) };
  }

  function renderSpectrum(rows) {
    const { good, bad } = spectrumSeries(rows);
    if (!good.length && !bad.length) {
      elements.spectrumChart.innerHTML = '<div class="chart-empty">没有可显示的频谱。</div>';
      elements.spectrumCaption.textContent = "";
      return;
    }

    const width = Math.max(360, elements.spectrumChart.clientWidth || 860);
    const height = 390;
    const margin = { top: 34, right: 22, bottom: 54, left: 64 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const all = good.concat(bad).map((point) => [point[0], 10 * Math.log10(point[1])]);
    const minimumX = Math.log10(Math.max(0.1, Math.min(...all.map((point) => point[0]))));
    const maximumX = Math.log10(Math.max(...all.map((point) => point[0])));
    let minimumY = Math.floor(Math.min(...all.map((point) => point[1])) / 10) * 10;
    let maximumY = Math.ceil(Math.max(...all.map((point) => point[1])) / 10) * 10;
    if (maximumY - minimumY < 20) maximumY = minimumY + 20;

    const x = (frequency) =>
      margin.left +
      ((Math.log10(frequency) - minimumX) / (maximumX - minimumX)) * plotWidth;
    const y = (db) =>
      margin.top + plotHeight - ((db - minimumY) / (maximumY - minimumY)) * plotHeight;
    const svg = chartSvg(
      elements.spectrumChart,
      width,
      height,
      "Good 与 Bad 的中位频谱",
      "绿色为 Good 中位频谱，红色为 Bad 中位频谱。阴影为当前选择频带。",
    );

    for (let tick = minimumY; tick <= maximumY; tick += 20) {
      const tickY = y(tick);
      svg.append(
        svgElement("line", {
          x1: margin.left,
          y1: tickY,
          x2: margin.left + plotWidth,
          y2: tickY,
          class: "grid-line",
        }),
      );
      appendAxisText(svg, margin.left - 10, tickY + 4, String(tick), "end");
    }

    const frequencyTicks = [1, 10, 100, 1000, 10000];
    for (const tick of frequencyTicks) {
      if (tick < Math.pow(10, minimumX) || tick > Math.pow(10, maximumX)) continue;
      const tickX = x(tick);
      svg.append(
        svgElement("line", {
          x1: tickX,
          y1: margin.top,
          x2: tickX,
          y2: margin.top + plotHeight,
          class: "grid-line",
        }),
      );
      appendAxisText(
        svg,
        tickX,
        height - 30,
        tick >= 1000 ? `${tick / 1000}k` : String(tick),
      );
    }

    const feature = FEATURE_BY_ID.get(state.featureId);
    const range = RANGE_BY_FEATURE[state.featureId];
    const sameDomain = range && feature?.domain === "vibration";
    if (sameDomain) {
      const left = x(Math.max(Math.pow(10, minimumX), Math.max(0.5, range[0])));
      const right = x(Math.min(Math.pow(10, maximumX), range[1]));
      if (right > left) {
        svg.append(
          svgElement("rect", {
            x: left,
            y: margin.top,
            width: right - left,
            height: plotHeight,
            class: "selection-band",
          }),
        );
        appendAxisText(
          svg,
          (left + right) / 2,
          margin.top - 10,
          feature.label,
        );
      }
    }

    const lineFor = (points, className) => {
      const path = points
        .map((point, index) => `${index ? "L" : "M"}${x(point[0])},${y(10 * Math.log10(point[1]))}`)
        .join(" ");
      svg.append(svgElement("path", { d: path, class: className }));
    };
    if (good.length) lineFor(good, "good-line");
    if (bad.length) lineFor(bad, "bad-line");

    const legendY = 15;
    svg.append(svgElement("line", { x1: width - 156, y1: legendY, x2: width - 136, y2: legendY, class: "good-line" }));
    appendAxisText(svg, width - 128, legendY + 4, "Good", "start");
    svg.append(svgElement("line", { x1: width - 72, y1: legendY, x2: width - 52, y2: legendY, class: "bad-line" }));
    appendAxisText(svg, width - 44, legendY + 4, "Bad", "start");
    appendAxisText(svg, margin.left + plotWidth / 2, height - 6, "频率（kHz，对数轴）");
    elements.spectrumCaption.textContent =
      "振动分带功率范围为 0–25.6 kHz。绿色曲线是 Good 会话 1 kHz 分带功率的中位数，红色曲线是 Bad 的中位数；这是带功率，不是 PSD。纵轴单位为 dB re 1 V²。";
    setCoordinateConfig(elements.spectrumChart, {
      title: "分带功率中位数",
      regions: [
        {
          left: margin.left,
          right: margin.left + plotWidth,
          top: margin.top,
          bottom: margin.top + plotHeight,
          xLabel: "频率",
          yLabel: "分带功率",
          x: (pixel) => {
            const frequency = inverseLog(pixel, margin.left, margin.left + plotWidth, minimumX, maximumX);
            return `${frequency < 10 ? frequency.toFixed(2) : frequency.toFixed(1)} kHz`;
          },
          y: (pixel) => `${inverseLinear(pixel, margin.top + plotHeight, margin.top, minimumY, maximumY).toFixed(1)} dB re 1 V²`,
        },
      ],
    });
  }

  function renderWindowScatter(rows) {
    const reference = rows[0]?.goodReference;
    const orderedRows = [...rows].sort(
      (a, b) =>
        (a.session.state === "Good" ? 0 : 1) - (b.session.state === "Good" ? 0 : 1) ||
        a.session.short.localeCompare(b.session.short),
    );
    const series = orderedRows
      .map((row) => {
        const raw =
          DATA.windowSeries[row.session.id]?.features?.[
            `${state.channel}_${state.featureId}`
          ]?.[state.metric === "power" ? "power" : "ratio"] || [];
        const points = raw
          .map((value, valueIndex) => ({
            value: toDb(value, reference),
            windowIndex: valueIndex + 1,
          }))
          .filter((point) => Number.isFinite(point.value));
        return { row, points };
      })
      .filter((item) => item.points.length);

    if (!series.length) {
      elements.windowScatterChart.innerHTML =
        '<div class="chart-empty">没有可显示的逐秒窗口。</div>';
      elements.windowScatterCaption.textContent = "";
      return;
    }

    const quantile = (sorted, probability) => {
      if (!sorted.length) return null;
      const position = (sorted.length - 1) * probability;
      const lower = Math.floor(position);
      const upper = Math.min(lower + 1, sorted.length - 1);
      const fraction = position - lower;
      return sorted[lower] + (sorted[upper] - sorted[lower]) * fraction;
    };
    series.forEach((item) => {
      const sorted = item.points.map((point) => point.value).sort((a, b) => a - b);
      const q1 = quantile(sorted, 0.25);
      const medianValue = quantile(sorted, 0.5);
      const q3 = quantile(sorted, 0.75);
      const iqr = q3 - q1;
      item.stats = {
        sorted,
        minimum: sorted[0],
        maximum: sorted[sorted.length - 1],
        q1,
        median: medianValue,
        q3,
        lowerWhisker: Math.max(sorted[0], q1 - 1.5 * iqr),
        upperWhisker: Math.min(sorted[sorted.length - 1], q3 + 1.5 * iqr),
      };
    });

    const allValues = series
      .flatMap((item) => item.points.map((point) => point.value))
      .concat([0, state.threshold]);
    let [minimum, maximum] = numericDomain([allValues], true, 0.08);
    const step = numericStep(minimum, maximum, 5);
    minimum = Math.floor(minimum / step) * step;
    maximum = Math.ceil(maximum / step) * step;
    if (maximum - minimum < step * 2) maximum = minimum + step * 2;

    const width = Math.max(760, elements.windowScatterChart.clientWidth || 980);
    const height = 470;
    const margin = { top: 64, right: 28, bottom: 90, left: 72 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const columnWidth = plotWidth / series.length;
    const x = (index) => margin.left + (index + 0.5) * columnWidth;
    const y = (value) =>
      margin.top + plotHeight - ((value - minimum) / (maximum - minimum || 1)) * plotHeight;
    const svg = chartSvg(
      elements.windowScatterChart,
      width,
      height,
      "所有一秒窗口的分布",
      "每个会话一列，圆点为全部 1 秒窗口，箱体为第 25% 到 75% 分位区间，粗线为中位数，须为 1.5 倍四分位距。",
    );

    const goodCount = series.filter((item) => item.row.session.state === "Good").length;
    const goodWidth = (goodCount / series.length) * plotWidth;
    if (goodCount > 0) {
      svg.append(
        svgElement("rect", {
          x: margin.left,
          y: margin.top,
          width: goodWidth,
          height: plotHeight,
          fill: "rgba(100, 200, 155, 0.055)",
        }),
      );
      appendAxisText(
        svg,
        margin.left + goodWidth / 2,
        24,
        "Good（正常参照）",
      );
    }
    if (goodCount < series.length) {
      const badLeft = margin.left + goodWidth;
      const badWidth = plotWidth - goodWidth;
      svg.append(
        svgElement("rect", {
          x: badLeft,
          y: margin.top,
          width: badWidth,
          height: plotHeight,
          fill: "rgba(237, 129, 114, 0.055)",
        }),
      );
      appendAxisText(svg, badLeft + badWidth / 2, 24, "Bad（内漏异常）");
      svg.append(
        svgElement("line", {
          x1: badLeft,
          y1: margin.top,
          x2: badLeft,
          y2: margin.top + plotHeight,
          class: "zero-line",
        }),
      );
    }
    svg.append(
      svgElement(
        "text",
        {
          x: width - margin.right,
          y: 43,
          "text-anchor": "end",
          fill: "#91a09f",
          "font-size": 11.5,
        },
        "箱体 = 25%–75% · 粗线 = 中位数 · 须 = 1.5×IQR",
      ),
    );

    for (let tick = minimum; tick <= maximum + step * 0.01; tick += step) {
      const tickY = y(tick);
      svg.append(
        svgElement("line", {
          x1: margin.left,
          y1: tickY,
          x2: margin.left + plotWidth,
          y2: tickY,
          class: Math.abs(tick) < 1e-9 ? "zero-line" : "grid-line",
        }),
      );
      appendAxisText(
        svg,
        margin.left - 10,
        tickY + 4,
        `${tick > 0 ? "+" : ""}${axisNumber(tick)}`,
        "end",
      );
    }
    const yLabelX = 19;
    const yLabelY = margin.top + plotHeight / 2;
    svg.append(
      svgElement(
        "text",
        {
          x: yLabelX,
          y: yLabelY,
          transform: `rotate(-90 ${yLabelX} ${yLabelY})`,
          "text-anchor": "middle",
          fill: "#b9c6c4",
          "font-size": 12,
        },
        "相对 Good 基线（dB）",
      ),
    );

    const thresholdY = y(state.threshold);
    svg.append(
      svgElement("line", {
        x1: margin.left,
        y1: thresholdY,
        x2: margin.left + plotWidth,
        y2: thresholdY,
        class: "threshold-line",
      }),
    );
    svg.append(
      svgElement(
        "text",
        {
          x: margin.left + 6,
          y: thresholdY - 6,
          "text-anchor": "start",
          fill: "#e6b95d",
          "font-size": 11,
        },
        `阈值 ${formatDb(state.threshold)}`,
      ),
    );

    series.forEach((item, index) => {
      const centerX = x(index);
      const color = sessionColor(item.row.session, index);
      const { q1, median: medianValue, q3, lowerWhisker, upperWhisker } = item.stats;
      const boxWidth = Math.min(38, columnWidth * 0.48);
      if (index > 0) {
        svg.append(
          svgElement("line", {
            x1: margin.left + index * columnWidth,
            y1: margin.top,
            x2: margin.left + index * columnWidth,
            y2: margin.top + plotHeight,
            class: "grid-line",
          }),
        );
      }

      svg.append(
        svgElement("line", {
          x1: centerX,
          y1: y(upperWhisker),
          x2: centerX,
          y2: y(lowerWhisker),
          stroke: color,
          "stroke-width": 1.5,
          opacity: 0.85,
        }),
      );
      for (const whiskerValue of [lowerWhisker, upperWhisker]) {
        svg.append(
          svgElement("line", {
            x1: centerX - boxWidth / 2,
            y1: y(whiskerValue),
            x2: centerX + boxWidth / 2,
            y2: y(whiskerValue),
            stroke: color,
            "stroke-width": 1.5,
            opacity: 0.85,
          }),
        );
      }
      svg.append(
        svgElement("rect", {
          x: centerX - boxWidth / 2,
          y: y(q3),
          width: boxWidth,
          height: Math.max(2, y(q1) - y(q3)),
          rx: 2,
          fill: color,
          "fill-opacity": 0.14,
          stroke: color,
          "stroke-width": 1.5,
        }),
      );

      const spread = Math.min(62, columnWidth * 0.72);
      item.points.forEach((windowPoint, pointIndex) => {
        const phase = ((pointIndex * 0.61803398875) % 1) - 0.5;
        const marker = svgElement("circle", {
          cx: clamp(centerX + phase * spread, margin.left + 3, margin.left + plotWidth - 3),
          cy: y(windowPoint.value),
          r: 2.7,
          fill: color,
          opacity: 0.58,
          stroke: "#0f161b",
          "stroke-width": 0.55,
        });
        marker.append(
          svgElement(
            "title",
            {},
            `${item.row.session.short} · 第 ${windowPoint.windowIndex} 个窗口：${formatDb(windowPoint.value)}`,
          ),
        );
        svg.append(marker);
      });

      svg.append(
        svgElement("line", {
          x1: centerX - boxWidth / 2 - 2,
          y1: y(medianValue),
          x2: centerX + boxWidth / 2 + 2,
          y2: y(medianValue),
          stroke: color,
          "stroke-width": 3.4,
        }),
      );
      svg.append(
        svgElement(
          "text",
          {
            x: centerX,
            y: height - 55,
            "text-anchor": "middle",
            fill: color,
            "font-weight": 600,
            "font-size": 12,
          },
          `${item.row.session.short} · ${item.row.session.state}`,
        ),
      );
      appendAxisText(
        svg,
        centerX,
        height - 37,
        `${item.points.length} 窗 · 中位 ${medianValue > 0 ? "+" : ""}${medianValue.toFixed(1)}`,
      );
    });
    appendAxisText(svg, margin.left + plotWidth / 2, height - 9, "采集会话（按 Good / Bad 分组）");

    elements.windowScatterCaption.textContent =
      "每个点是一个 1 秒窗口；箱体为第 25%–75% 分位区间（IQR），粗线为中位数，须延伸到 1.5×IQR 内最远的数据点。颜色固定对应 G1、G2、B1–B4；纵轴为相对同口径 Good 中位基线的 dB 差。箱体和点越集中，说明会话内部越稳定。";
    setCoordinateConfig(elements.windowScatterChart, {
      title: "所有一秒窗口",
      regions: [
        {
          left: margin.left,
          right: margin.left + plotWidth,
          top: margin.top,
          bottom: margin.top + plotHeight,
          xLabel: "会话",
          yLabel: "相对 Good",
          x: (pixel) => {
            const index = clamp(
              Math.floor(((pixel - margin.left) / plotWidth) * series.length),
              0,
              series.length - 1,
            );
            return `${series[index].row.session.short} · ${series[index].row.session.state}`;
          },
          y: (pixel) =>
            formatDb(inverseLinear(pixel, margin.top + plotHeight, margin.top, minimum, maximum)),
          extra: (pixelX) => {
            const index = clamp(
              Math.floor(((pixelX - margin.left) / plotWidth) * series.length),
              0,
              series.length - 1,
            );
            const item = series[index];
            const overThreshold = item.points.filter((point) =>
              state.direction === "high"
                ? point.value > state.threshold
                : point.value < state.threshold,
            ).length;
            return [
              ["窗口数", `${item.points.length} 个`],
              ["中位数", formatDb(item.stats.median)],
              ["25%–75%", `${formatDb(item.stats.q1)} ～ ${formatDb(item.stats.q3)}`],
              ["最小–最大", `${formatDb(item.stats.minimum)} ～ ${formatDb(item.stats.maximum)}`],
              [
                state.direction === "high" ? "高于阈值" : "低于阈值",
                `${overThreshold} 个窗口`,
              ],
            ];
          },
        },
      ],
    });
  }

  function heatColor(value) {
    const bounded = clamp(value, -20, 20);
    if (bounded >= 0) {
      const t = bounded / 20;
      return `rgb(${Math.round(80 + 145 * t)}, ${Math.round(105 - 5 * t)}, ${Math.round(120 - 35 * t)})`;
    }
    const t = -bounded / 20;
    return `rgb(${Math.round(80 - 25 * t)}, ${Math.round(105 + 20 * t)}, ${Math.round(120 + 48 * t)})`;
  }

  function renderHeatmap(rows) {
    if (!rows.length) {
      elements.heatmapChart.innerHTML = '<div class="chart-empty">没有热图数据。</div>';
      return;
    }
    const firstSpectrum = DATA.spectrum[rows[0].session.id]?.[state.channel]?.vibration;
    if (!firstSpectrum?.length) {
      elements.heatmapChart.innerHTML = '<div class="chart-empty">没有分带频谱数据。</div>';
      return;
    }

    const frequencies = firstSpectrum.map((point) => point[0]);
    const goodSessions = rows.filter((row) => row.session.state === "Good");
    const goodBaseline = frequencies.map((frequency, bandIndex) =>
      median(
        goodSessions
          .map((row) => DATA.spectrum[row.session.id]?.[state.channel]?.vibration)
          .filter(Boolean)
          .map((points) => points[bandIndex]?.[1])
          .filter((value) => Number.isFinite(value) && value > 0),
      ),
    );

    const width = Math.max(420, elements.heatmapChart.clientWidth || 900);
    const rowHeight = 25;
    const height = 72 + rows.length * rowHeight + 54;
    const margin = { top: 48, right: 24, bottom: 54, left: 126 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = rows.length * rowHeight;
    const cellWidth = plotWidth / frequencies.length;
    const svg = chartSvg(
      elements.heatmapChart,
      width,
      height,
      "各会话相对 Good 中位频谱的分带热图",
      "红色表示偏高，蓝色表示偏低，每一格为会话中位功率相对 Good 的分贝差。",
    );

    rows.forEach((row, rowIndex) => {
      const points = DATA.spectrum[row.session.id]?.[state.channel]?.vibration || [];
      points.forEach((point, bandIndex) => {
        const baseline = goodBaseline[bandIndex];
        const value = baseline > 0 ? 10 * Math.log10(point[1] / baseline) : 0;
        const cell = svgElement("rect", {
          x: margin.left + bandIndex * cellWidth,
          y: margin.top + rowIndex * rowHeight,
          width: Math.max(1, cellWidth + 0.45),
          height: rowHeight - 1,
          fill: heatColor(value),
        });
        cell.append(
          svgElement(
            "title",
            {},
            `${row.session.short} · ${point[0]} kHz：${formatDb(value)}`,
          ),
        );
        svg.append(cell);
      });
      appendAxisText(
        svg,
        margin.left - 10,
        margin.top + rowIndex * rowHeight + rowHeight / 2 + 4,
        `${row.session.short} · ${row.session.state}`,
        "end",
      );
    });

    const maxFrequency = frequencies[frequencies.length - 1];
    const tickStep = 5;
    for (let frequency = 0; frequency <= maxFrequency; frequency += tickStep) {
      appendAxisText(
        svg,
        margin.left + (frequency / maxFrequency) * plotWidth,
        height - 31,
        `${frequency}k`,
      );
    }
    appendAxisText(svg, margin.left + plotWidth / 2, height - 7, "频率（kHz）");

    const range = RANGE_BY_FEATURE[state.featureId];
    const feature = FEATURE_BY_ID.get(state.featureId);
    const sameDomain = range && feature?.domain === "vibration";
    if (sameDomain) {
      const startIndex = frequencies.findIndex((value) => value >= range[0] / 1000);
      const endIndex = frequencies.findIndex((value) => value >= range[1] / 1000);
      if (startIndex >= 0) {
        svg.append(
          svgElement("rect", {
            x: margin.left + startIndex * cellWidth,
            y: margin.top - 3,
            width: (Math.max(startIndex + 1, endIndex) - startIndex) * cellWidth,
            height: plotHeight + 6,
            fill: "none",
            stroke: "var(--accent)",
            "stroke-width": 1.5,
          }),
        );
      }
    }

    const scaleX = width - 150;
    for (let index = 0; index < 5; index += 1) {
      const value = -20 + index * 10;
      svg.append(
        svgElement("rect", {
          x: scaleX + index * 18,
          y: 12,
          width: 18,
          height: 8,
          fill: heatColor(value),
        }),
      );
    }
    appendAxisText(svg, scaleX - 4, 20, "−20", "end");
    appendAxisText(svg, scaleX + 94, 20, "+20 dB", "start");
    elements.heatmapCaption.textContent =
      "振动按 1 kHz 分带（0–25.6 kHz），显示每次会话相对同口径 Good 中位分带功率的偏差。";
    setCoordinateConfig(elements.heatmapChart, {
      title: "会话级分带差异",
      regions: [
        {
          left: margin.left,
          right: margin.left + plotWidth,
          top: margin.top,
          bottom: margin.top + plotHeight,
          xLabel: "频率",
          yLabel: "会话",
          x: (pixel) => {
            const band = clamp(Math.floor((pixel - margin.left) / cellWidth), 0, frequencies.length - 1);
            return `${frequencies[band]} kHz`;
          },
          y: (pixel) => {
            const rowIndex = clamp(Math.floor((pixel - margin.top) / rowHeight), 0, rows.length - 1);
            return `${rows[rowIndex].session.short} · ${rows[rowIndex].session.state}`;
          },
          extra: (pixelX, pixelY) => {
            const band = clamp(Math.floor((pixelX - margin.left) / cellWidth), 0, frequencies.length - 1);
            const rowIndex = clamp(Math.floor((pixelY - margin.top) / rowHeight), 0, rows.length - 1);
            const point = DATA.spectrum[rows[rowIndex].session.id]?.[state.channel]?.vibration?.[band];
            const baseline = goodBaseline[band];
            const value = point && baseline > 0 ? 10 * Math.log10(point[1] / baseline) : null;
            return [["相对 Good", formatDb(value)]];
          },
        },
      ],
    });
  }

  function renderMigration() {
    const groups = DATA.calibers
      .map((caliber) => {
        const sessions = DATA.sessions.filter((session) => session.caliberId === caliber.id);
        const reference = median(
          sessions
            .filter((session) => session.state === "Good")
            .map((session) => featureValue(session, state.channel, state.featureId, state.metric)),
        );
        return {
          caliber,
          sessions: sessions.map((session) => ({
            session,
            relativeDb: toDb(
              featureValue(session, state.channel, state.featureId, state.metric),
              reference,
            ),
          })),
        };
      })
      .filter((group) => group.sessions.length);

    const allValues = groups
      .flatMap((group) => group.sessions.map((item) => item.relativeDb))
      .filter(Number.isFinite)
      .concat([0, state.threshold]);
    if (!allValues.length) {
      elements.migrationChart.innerHTML = '<div class="chart-empty">没有跨口径数据。</div>';
      return;
    }

    const minimum = Math.floor(Math.min(...allValues) / 10) * 10;
    const maximum = Math.ceil(Math.max(...allValues) / 10) * 10;
    const width = Math.max(420, elements.migrationChart.clientWidth || 900);
    const height = 380;
    const margin = { top: 34, right: 24, bottom: 74, left: 60 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const y = (value) =>
      margin.top + plotHeight - ((value - minimum) / (maximum - minimum || 1)) * plotHeight;
    const groupWidth = plotWidth / groups.length;
    const svg = chartSvg(
      elements.migrationChart,
      width,
      height,
      "不同口径的相对变化",
      "每个口径以自身 Good 中位数为 0 dB。",
    );

    for (let tick = Math.ceil(minimum / 20) * 20; tick <= maximum; tick += 20) {
      const tickY = y(tick);
      svg.append(
        svgElement("line", {
          x1: margin.left,
          y1: tickY,
          x2: margin.left + plotWidth,
          y2: tickY,
          class: tick === 0 ? "zero-line" : "grid-line",
        }),
      );
      appendAxisText(svg, margin.left - 9, tickY + 4, `${tick > 0 ? "+" : ""}${tick}`, "end");
    }
    svg.append(
      svgElement("line", {
        x1: margin.left,
        y1: y(state.threshold),
        x2: margin.left + plotWidth,
        y2: y(state.threshold),
        class: "threshold-line",
      }),
    );

    groups.forEach((group, groupIndex) => {
      const groupLeft = margin.left + groupIndex * groupWidth;
      if (groupIndex) {
        svg.append(
          svgElement("line", {
            x1: groupLeft,
            y1: margin.top,
            x2: groupLeft,
            y2: margin.top + plotHeight,
            class: "grid-line",
          }),
        );
      }
      const count = group.sessions.length;
      const slot = groupWidth / Math.max(count + 1, 2);
      group.sessions.forEach((item, index) => {
        if (!Number.isFinite(item.relativeDb)) return;
        const centerX = groupLeft + slot * (index + 1);
        const barWidth = Math.min(20, slot * 0.55);
        const barY = y(Math.max(0, item.relativeDb));
        const barHeight = Math.abs(y(item.relativeDb) - y(0));
        const bar = svgElement("rect", {
          x: centerX - barWidth / 2,
          y: barY,
          width: barWidth,
          height: barHeight,
          rx: 3,
          class: item.session.state === "Good" ? "good-bar" : "bad-bar",
        });
        bar.append(
          svgElement(
            "title",
            {},
            `${group.caliber.label} · ${item.session.short} · ${formatDb(item.relativeDb)}`,
          ),
        );
        svg.append(bar);
        appendAxisText(svg, centerX, height - 44, item.session.short);
      });
      appendAxisText(svg, groupLeft + groupWidth / 2, height - 17, group.caliber.label);
    });
    elements.migrationCaption.textContent =
      "每个口径分别以自身 Good 中位数为 0 dB。不同口径能看出方向是否相似，但绝对阈值不能直接互换。";
    setCoordinateConfig(elements.migrationChart, {
      title: "跨口径会话汇总",
      regions: [
        {
          left: margin.left,
          right: margin.left + plotWidth,
          top: margin.top,
          bottom: margin.top + plotHeight,
          xLabel: "口径 / 会话",
          yLabel: "功率差",
          x: (pixel) => {
            const groupIndex = clamp(Math.floor((pixel - margin.left) / groupWidth), 0, groups.length - 1);
            const group = groups[groupIndex];
            const groupLeft = margin.left + groupIndex * groupWidth;
            const slot = groupWidth / Math.max(group.sessions.length + 1, 2);
            const index = clamp(
              Math.round((pixel - groupLeft) / slot) - 1,
              0,
              group.sessions.length - 1,
            );
            const item = group.sessions[index];
            return `${group.caliber.label} · ${item.session.short} · ${item.session.state}`;
          },
          y: (pixel) => formatDb(inverseLinear(pixel, margin.top + plotHeight, margin.top, minimum, maximum)),
        },
      ],
    });
  }

  function renderWaveform() {
    const waveformData = window.VALVE_WAVEFORMS?.[state.sessionId];
    const session = SESSION_BY_ID.get(state.sessionId);
    if (!waveformData || !session) {
      elements.waveformChart.innerHTML = '<div class="chart-empty">没有波形包络数据。</div>';
      return;
    }
    const envelope = waveformData[state.channel] || [];
    if (!envelope.length) {
      elements.waveformChart.innerHTML = '<div class="chart-empty">当前通道没有波形数据。</div>';
      return;
    }

    const width = Math.max(420, elements.waveformChart.clientWidth || 900);
    const height = 360;
    const margin = { top: 30, right: 24, bottom: 55, left: 66 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const peak = Math.max(1e-12, ...envelope.map(([low, high]) => Math.max(Math.abs(low), Math.abs(high))));
    const x = (index) => margin.left + (index / Math.max(1, envelope.length - 1)) * plotWidth;
    const y = (value) => margin.top + plotHeight / 2 - (value / peak) * (plotHeight / 2 - 4);
    const svg = chartSvg(
      elements.waveformChart,
      width,
      height,
      `${session.short} 的原始波形包络`,
      "上下边界分别表示每 50 毫秒内信号的最大值和最小值。",
    );

    for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
      const time = waveformData.duration * fraction;
      appendAxisText(svg, margin.left + plotWidth * fraction, height - 27, `${time.toFixed(1)} s`);
    }
    for (const fraction of [-1, -0.5, 0, 0.5, 1]) {
      const value = peak * fraction;
      const tickY = y(value);
      svg.append(
        svgElement("line", {
          x1: margin.left,
          y1: tickY,
          x2: margin.left + plotWidth,
          y2: tickY,
          class: fraction === 0 ? "zero-line" : "grid-line",
        }),
      );
      appendAxisText(
        svg,
        margin.left - 9,
        tickY + 4,
        Math.abs(value) < 0.01 ? value.toExponential(1) : value.toFixed(3),
        "end",
      );
    }

    const upper = envelope.map((point, index) => `${index ? "L" : "M"}${x(index)},${y(point[1])}`).join(" ");
    const lower = [...envelope]
      .reverse()
      .map((point, reverseIndex) => `L${x(envelope.length - 1 - reverseIndex)},${y(point[0])}`)
      .join(" ");
    svg.append(
      svgElement("path", {
        d: `${upper} ${lower} Z`,
        fill: session.state === "Good" ? "var(--good-soft)" : "var(--bad-soft)",
        stroke: session.state === "Good" ? "var(--good)" : "var(--bad)",
        "stroke-width": 1,
      }),
    );

    for (const chunk of waveformData.chunks || []) {
      if (!chunk.gapBefore || chunk.gapBefore < 0.2) continue;
      const switchX = x(chunk.startBlock);
      const line = svgElement("line", {
        x1: switchX,
        y1: margin.top,
        x2: switchX,
        y2: margin.top + plotHeight,
        class: "threshold-line",
        opacity: 0.55,
      });
      line.append(
        svgElement("title", {}, `文件切换：${chunk.name}，之前间隔 ${chunk.gapBefore.toFixed(1)} 秒`),
      );
      svg.append(line);
    }
    appendAxisText(svg, margin.left + plotWidth / 2, height - 7, "有效采集时间");
    elements.waveformCaption.textContent = `${session.short}（${session.state}），${
      session.files
    } 个数据块，按 50 ms 最小值/最大值压缩显示；黄色虚线是存在断档的文件切换位置。`;
    setCoordinateConfig(elements.waveformChart, {
      title: `${session.short} 全会话包络`,
      regions: [
        {
          left: margin.left,
          right: margin.left + plotWidth,
          top: margin.top,
          bottom: margin.top + plotHeight,
          xLabel: "有效时间",
          yLabel: "电压",
          x: (pixel) => `${inverseLinear(pixel, margin.left, margin.left + plotWidth, 0, waveformData.duration).toFixed(2)} s`,
          y: (pixel) => {
            const value = inverseLinear(pixel, margin.top + plotHeight / 2 + plotHeight / 2, margin.top, -peak, peak);
            return `${Math.abs(value) < 0.01 ? value.toExponential(2) : value.toFixed(4)} V`;
          },
        },
      ],
    });
  }

  function orderedSessions() {
    return [...selectedSessions()].sort(
      (a, b) =>
        (a.state === "Good" ? 0 : 1) - (b.state === "Good" ? 0 : 1) ||
        a.short.localeCompare(b.short),
    );
  }

  function resetPairSessions() {
    for (const moduleKey of PAIR_MODULES) {
      state.pairs[moduleKey] = { goodId: null, badId: null };
    }
  }

  function ensurePairSessions(moduleKey) {
    const sessions = orderedSessions();
    const good = sessions.filter((item) => item.state === "Good");
    const bad = sessions.filter((item) => item.state === "Bad");
    const pair = state.pairs[moduleKey];
    if (!good.some((item) => item.id === pair.goodId)) pair.goodId = good[0]?.id || null;
    if (!bad.some((item) => item.id === pair.badId)) pair.badId = bad[0]?.id || null;
  }

  function renderPairSelect(moduleKey) {
    const sessions = orderedSessions();
    ensurePairSessions(moduleKey);
    const good = sessions.filter((item) => item.state === "Good");
    const bad = sessions.filter((item) => item.state === "Bad");
    const pair = state.pairs[moduleKey];
    const selects = PAIR_SELECT_MAP[moduleKey];
    selects.good.replaceChildren(
      ...good.map((item) => option(item.id, `${item.short} · Good`, item.id === pair.goodId)),
    );
    if (bad.length) {
      selects.bad.replaceChildren(
        ...bad.map((item) => option(item.id, `${item.short} · Bad`, item.id === pair.badId)),
      );
      selects.bad.disabled = false;
    } else {
      selects.bad.replaceChildren(option("", "当前口径没有 Bad"));
      selects.bad.disabled = true;
    }
  }

  function renderPairSelects() {
    for (const moduleKey of PAIR_MODULES) renderPairSelect(moduleKey);
  }

  function envelopePath(points, x, y) {
    const upper = points
      .map((point, index) => `${index ? "L" : "M"}${x(index)},${y(point[1])}`)
      .join(" ");
    const lower = [...points]
      .reverse()
      .map((point, reverseIndex) => {
        const originalIndex = points.length - 1 - reverseIndex;
        return `L${x(originalIndex)},${y(point[0])}`;
      })
      .join(" ");
    return `${upper} ${lower} Z`;
  }

  function renderWaveform2s() {
    const plot = window.VALVE_PLOTDATA;
    const good = SESSION_BY_ID.get(state.pairs.waveform.goodId);
    const bad = SESSION_BY_ID.get(state.pairs.waveform.badId);
    const goodPoints = plot?.wave2s?.[good?.id]?.[state.channel] || [];
    const badPoints = plot?.wave2s?.[bad?.id]?.[state.channel] || [];
    if (!goodPoints.length && !badPoints.length) {
      elements.waveform2sChart.innerHTML = '<div class="chart-empty">没有前 2 秒波形数据。</div>';
      return;
    }

    const width = Math.max(420, elements.waveform2sChart.clientWidth || 900);
    const height = 390;
    const margin = { top: 34, right: 24, bottom: 54, left: 66 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const maxPoints = Math.max(goodPoints.length, badPoints.length, 2);
    const peak = Math.max(
      1e-12,
      ...goodPoints.map((point) => Math.max(Math.abs(point[0]), Math.abs(point[1]))),
      ...badPoints.map((point) => Math.max(Math.abs(point[0]), Math.abs(point[1]))),
    );
    const x = (index) => margin.left + (index / (maxPoints - 1)) * plotWidth;
    const y = (value) => margin.top + plotHeight / 2 - (value / peak) * (plotHeight / 2 - 4);
    const svg = chartSvg(
      elements.waveform2sChart,
      width,
      height,
      "前 2 秒 Good 与 Bad 波形叠加",
      "绿色为 Good，红色为 Bad。每个 0.5 毫秒保留最小值和最大值。",
    );

    for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
      appendAxisText(
        svg,
        margin.left + plotWidth * fraction,
        height - 28,
        `${(plot.waveformSeconds * fraction).toFixed(2)} s`,
      );
    }
    for (const fraction of [-1, -0.5, 0, 0.5, 1]) {
      const value = peak * fraction;
      const tickY = y(value);
      svg.append(
        svgElement("line", {
          x1: margin.left,
          y1: tickY,
          x2: margin.left + plotWidth,
          y2: tickY,
          class: fraction === 0 ? "zero-line" : "grid-line",
        }),
      );
      appendAxisText(
        svg,
        margin.left - 9,
        tickY + 4,
        Math.abs(value) < 0.01 ? value.toExponential(1) : value.toFixed(3),
        "end",
      );
    }

    if (goodPoints.length) {
      svg.append(
        svgElement("path", {
          d: envelopePath(goodPoints, x, y),
          fill: "var(--good-soft)",
          stroke: "var(--good)",
          "stroke-width": 0.6,
          opacity: 0.75,
        }),
      );
    }
    if (badPoints.length) {
      svg.append(
        svgElement("path", {
          d: envelopePath(badPoints, x, y),
          fill: "var(--bad-soft)",
          stroke: "var(--bad)",
          "stroke-width": 0.6,
          opacity: 0.65,
        }),
      );
    }
    svg.append(svgElement("line", { x1: width - 156, y1: 15, x2: width - 136, y2: 15, class: "good-line" }));
    appendAxisText(svg, width - 128, 19, good ? `Good · ${good.short}` : "Good", "start");
    if (bad) {
      svg.append(svgElement("line", { x1: width - 72, y1: 15, x2: width - 52, y2: 15, class: "bad-line" }));
      appendAxisText(svg, width - 44, 19, `Bad · ${bad.short}`, "start");
    }
    appendAxisText(svg, margin.left + plotWidth / 2, height - 7, "相对时间（秒）");
    elements.waveform2sCaption.textContent = `当前选择 Good ${good?.short || "—"}、Bad ${
      bad?.short || "—"
    }；当前通道为 ${
      state.channel === "ch1" ? "CH1 / AIN1" : "CH2 / AIN2"
    }。当前只按振动信号处理；波形取每个会话按时间排序后的前 2 秒，每 0.5 ms 保留最小值和最大值。`;
    setCoordinateConfig(elements.waveform2sChart, {
      title: "前 2 秒波形",
      regions: [
        {
          left: margin.left,
          right: margin.left + plotWidth,
          top: margin.top,
          bottom: margin.top + plotHeight,
          xLabel: "时间",
          yLabel: "电压",
          x: (pixel) => `${inverseLinear(pixel, margin.left, margin.left + plotWidth, 0, plot.waveformSeconds).toFixed(4)} s`,
          y: (pixel) => {
            const value = inverseLinear(pixel, margin.top + plotHeight, margin.top, -peak, peak);
            return `${Math.abs(value) < 0.01 ? value.toExponential(2) : value.toFixed(4)} V`;
          },
        },
      ],
    });
  }

  function renderPsd() {
    const wordPsd = window.VALVE_PSDWORD;
    const frequencies = wordPsd?.lowFrequency || [];
    if (!frequencies.length) {
      elements.psdChart.innerHTML = '<div class="chart-empty">没有 PSD 数据。</div>';
      return;
    }
    const groupMode = state.psdCompareMode === "group";
    const sessions = selectedSessions();
    const goodSessions = sessions.filter((session) => session.state === "Good");
    const badSessions = sessions.filter((session) => session.state === "Bad");
    elements.psdGoodSelect.disabled = groupMode;
    elements.psdBadSelect.disabled = groupMode || !badSessions.length;
    const good = SESSION_BY_ID.get(state.pairs.psd.goodId);
    const bad = SESSION_BY_ID.get(state.pairs.psd.badId);
    const goodRecord = wordPsd?.sessions?.[good?.id];
    const badRecord = wordPsd?.sessions?.[bad?.id];
    const lowFor = (session) =>
      wordPsd?.sessions?.[session.id]?.chunks?.[state.channel]?.low || [];
    const medianPowerSeries = (groupSessions) => {
      const arrays = groupSessions
        .map(lowFor)
        .filter((values) => values.length === frequencies.length);
      if (!arrays.length) return [];
      return frequencies.map((_, frequencyIndex) => {
        const powers = arrays
          .map((values) => 10 ** (values[frequencyIndex] / 10))
          .filter((value) => Number.isFinite(value) && value > 0);
        return powers.length ? 10 * Math.log10(median(powers)) : null;
      });
    };
    const goodValues = groupMode
      ? medianPowerSeries(goodSessions)
      : goodRecord?.chunks?.[state.channel]?.low || [];
    const badValues = groupMode
      ? medianPowerSeries(badSessions)
      : badRecord?.chunks?.[state.channel]?.low || [];
    const allValues = goodValues.concat(badValues).filter(Number.isFinite);
    if (!allValues.length) {
      elements.psdChart.innerHTML = '<div class="chart-empty">没有可显示的 PSD 数据。</div>';
      elements.psdCaption.textContent = "";
      return;
    }
    const goodLabel = groupMode
      ? `Good · 全部 ${goodSessions.length} 次（中位数）`
      : good
        ? `Good · ${good.short}`
        : "Good";
    const badLabel = groupMode
      ? badSessions.length
        ? `Bad · 全部 ${badSessions.length} 次（中位数）`
        : "当前口径没有 Bad"
      : bad
        ? `Bad · ${bad.short}`
        : "Bad";

    const width = Math.max(420, elements.psdChart.clientWidth || 900);
    const height = 390;
    const margin = { top: 34, right: 24, bottom: 54, left: 70 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const minimum = Math.floor((Math.min(...allValues) - 3) / 10) * 10;
    const maximum = Math.ceil((Math.max(...allValues) + 3) / 10) * 10;
    const maxFrequency = frequencies[frequencies.length - 1];
    const x = (frequency) => margin.left + (frequency / maxFrequency) * plotWidth;
    const y = (value) =>
      margin.top + plotHeight - ((value - minimum) / (maximum - minimum || 1)) * plotHeight;
    const svg = chartSvg(
      elements.psdChart,
      width,
      height,
      groupMode
        ? "Good 组与 Bad 组的振动 Welch PSD"
        : "Good 与 Bad 的振动 Welch PSD",
      groupMode
        ? "绿色为当前口径全部 Good 会话的线性功率中位数，红色为全部 Bad 会话的线性功率中位数。"
        : "绿色为 Good，红色为 Bad，纵轴单位为 dB re 1 V²/Hz。",
    );

    for (let tick = minimum; tick <= maximum; tick += 10) {
      const tickY = y(tick);
      svg.append(
        svgElement("line", {
          x1: margin.left,
          y1: tickY,
          x2: margin.left + plotWidth,
          y2: tickY,
          class: "grid-line",
        }),
      );
      appendAxisText(svg, margin.left - 9, tickY + 4, String(tick), "end");
    }
    const tickStep = 5000;
    for (let frequency = 0; frequency <= maxFrequency; frequency += tickStep) {
      const tickX = x(frequency);
      appendAxisText(
        svg,
        tickX,
        height - 29,
        `${frequency / 1000}k`,
        frequency === 0 ? "start" : frequency + tickStep > maxFrequency ? "end" : "middle",
      );
    }

    const line = (values, className) => {
      if (!values.length) return;
      const path = values
        .map((value, index) => `${index ? "L" : "M"}${x(frequencies[index])},${y(value)}`)
        .join(" ");
      svg.append(svgElement("path", { d: path, class: className }));
    };
    line(goodValues, "good-line");
    line(badValues, "bad-line");
    const legendTextWidth = (text) =>
      [...text].reduce(
        (total, character) =>
          total + (/[\u4e00-\u9fff（）]/.test(character) ? 12 : 6.8),
        0,
      );
    let legendCursor = width - margin.right;
    const drawLegendItem = (text, className) => {
      const textWidth = legendTextWidth(text);
      const textX = legendCursor - textWidth;
      const lineX = textX - 22;
      svg.append(
        svgElement("line", {
          x1: lineX,
          y1: 15,
          x2: lineX + 16,
          y2: 15,
          class: className,
        }),
      );
      appendAxisText(svg, textX, 19, text, "start");
      legendCursor = lineX - 18;
    };
    if (badValues.length) drawLegendItem(badLabel, "bad-line");
    drawLegendItem(goodLabel, "good-line");
    appendAxisText(svg, margin.left + plotWidth / 2, height - 7, "频率（kHz）");
    const methodText = `PSD 使用第一段完整 10 秒连续数据、完整 10 秒 Hann 窗，原始频率分辨率 ${
      wordPsd?.resolutionHz ?? 0.1
    } Hz；网页显示采用峰值保留降采样，避免窄峰被平均掉。`;
    if (groupMode) {
      elements.psdCaption.textContent = `${methodText}当前为完整组对比：在每个频率点先把各会话 PSD 转回线性功率，分别对当前口径的全部 Good 和全部 Bad 取中位数，再换算回 dB。Good：${goodSessions.length} 次；Bad：${badSessions.length} 次。纵轴单位 dB re 1 V²/Hz。`;
    } else {
      elements.psdCaption.textContent = `${methodText}Good 数据段：${
        goodRecord?.file || "—"
      }；Bad 数据段：${badRecord?.file || "—"}。纵轴单位 dB re 1 V²/Hz。`;
    }
    setCoordinateConfig(elements.psdChart, {
      title: groupMode ? "Welch PSD · 完整组中位" : "Welch PSD · 单会话对比",
      regions: [
        {
          left: margin.left,
          right: margin.left + plotWidth,
          top: margin.top,
          bottom: margin.top + plotHeight,
          xLabel: "频率",
          yLabel: "PSD",
          x: (pixel) => `${(inverseLinear(pixel, margin.left, margin.left + plotWidth, 0, maxFrequency) / 1000).toFixed(1)} kHz`,
          y: (pixel) => `${inverseLinear(pixel, margin.top + plotHeight, margin.top, minimum, maximum).toFixed(2)} dB re 1 V²/Hz`,
        },
      ],
    });
  }

  function numericDomain(arrays, includeZero = false, padRatio = 0.08) {
    const values = arrays.flat().filter(Number.isFinite);
    if (!values.length) return [0, 1];
    let minimum = Math.min(...values);
    let maximum = Math.max(...values);
    if (maximum - minimum < 1e-9) {
      const padding = Math.max(Math.abs(maximum) * 0.1, 0.01);
      minimum -= padding;
      maximum += padding;
    } else {
      const padding = (maximum - minimum) * padRatio;
      minimum -= padding;
      maximum += padding;
    }
    if (includeZero) {
      minimum = Math.min(0, minimum);
      maximum = Math.max(0, maximum);
    }
    return [minimum, maximum];
  }

  function numericStep(minimum, maximum, targetTicks = 4) {
    const span = Math.abs(maximum - minimum) || 1;
    const rough = span / Math.max(1, targetTicks);
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const normalized = rough / magnitude;
    const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
    return nice * magnitude;
  }

  function axisNumber(value) {
    const absolute = Math.abs(value);
    if (absolute >= 100) return value.toFixed(0);
    if (absolute >= 10) return value.toFixed(1);
    if (absolute >= 1) return value.toFixed(2);
    return value.toFixed(3);
  }

  function powerDb(value) {
    return Number.isFinite(value) && value > 0 ? 10 * Math.log10(value) : null;
  }

  function tsaResidualEnergyPercent(record) {
    if (
      !record ||
      !Number.isFinite(record.signalRmsMv) ||
      record.signalRmsMv <= 0 ||
      !Number.isFinite(record.residualRmsMvOverall)
    ) {
      return null;
    }
    return (
      100 *
      (record.residualRmsMvOverall ** 2) /
      (record.signalRmsMv ** 2)
    );
  }

  function renderTsaRaw() {
    const container = elements.tsaRawChart;
    const data = window.VALVE_TSA;
    const pair = state.pairs.tsa;
    const good = data?.[pair.goodId]?.channels?.[state.channel]?.reference;
    const bad = data?.[pair.badId]?.channels?.[state.channel]?.reference;
    if (!good && !bad) {
      const contextRecord =
        data?.[pair.goodId] || data?.[pair.badId] || null;
      const message =
        contextRecord?.reason ||
        "当前口径未提供 TSA 数据。";
      container.innerHTML = `<div class="chart-empty">${escapeHtml(message)}</div>`;
      elements.tsaRawCaption.textContent = message;
      return;
    }

    const referenceLabel =
      good?.referenceLabel ||
      bad?.referenceLabel ||
      (Number.isFinite(good?.frequencyHz)
        ? `约 ${good.frequencyHz.toFixed(1)} Hz`
        : Number.isFinite(bad?.frequencyHz)
          ? `约 ${bad.frequencyHz.toFixed(1)} Hz`
          : "当前参考频点");
    const referenceTitle = `${referenceLabel} · 振动原波形 TSA 六联图`;
    const goodSample = good?.sampleCycles?.[0] || null;
    const badSample =
      bad?.sampleCycles?.[bad.sampleCycles.length - 1] || bad?.sampleCycles?.[0] || null;
    const width = Math.max(760, container.clientWidth || 1180);
    const height = 682;
    const margin = { top: 76, right: 24, bottom: 44, left: 64 };
    const gapX = 40;
    const gapY = 28;
    const panelWidth = (width - margin.left - margin.right - gapX * 2) / 3;
    const panelHeight = 270;
    const svg = chartSvg(
      container,
      width,
      height,
      referenceTitle,
      "依次为相位参考谱、同相循环平均、逐周期残差 RMS、Good 单周期残差、Bad 单周期残差和固定相位残差 RMS。",
    );
    const goodSession = SESSION_BY_ID.get(pair.goodId);
    const badSession = SESSION_BY_ID.get(pair.badId);
    const channelLabel = state.channel === "ch1" ? "CH1 / AIN1" : "CH2 / AIN2";
    svg.append(
      svgElement(
        "text",
        {
          x: margin.left,
          y: 20,
          "text-anchor": "start",
          fill: "#eef4f3",
          "font-weight": 600,
        },
        `${goodSession?.short || "Good"}（Good，${referenceLabel}，${good?.segmentsUsed ?? 1} 段中位，原始 RMS ${good?.signalRmsMv?.toFixed(2) ?? "—"} mV） vs ${
          badSession
            ? `${badSession.short}（Bad，${referenceLabel}，${bad?.segmentsUsed ?? 1} 段中位，原始 RMS ${bad?.signalRmsMv?.toFixed(2) ?? "—"} mV）`
            : "无 Bad"
        } · ${channelLabel}`,
      ),
    );
    svg.append(
      svgElement(
        "text",
        {
          x: margin.left,
          y: 42,
          "text-anchor": "start",
          fill: "#91a09f",
          "font-size": 11.5,
        },
        "标量取全部完整 10 秒段中位数；六联曲线取最接近中位同步占比的代表段。残差 RMS 为绝对 mV，会随整体幅值放大；相位零点独立，曲线偏移不代表 Good/Bad 标反。",
      ),
    );

    const legendX = width - 220;
    svg.append(svgElement("line", { x1: legendX, y1: 16, x2: legendX + 18, y2: 16, class: "good-line" }));
    appendAxisText(svg, legendX + 24, 20, "Good", "start");
    svg.append(
      svgElement("line", {
        x1: legendX + 78,
        y1: 16,
        x2: legendX + 96,
        y2: 16,
        class: "bad-line",
        "stroke-dasharray": "7 4",
      }),
    );
    appendAxisText(svg, legendX + 102, 20, "Bad", "start");

    const spectrumStartHz =
      good?.referenceSpectrumStartHz ?? bad?.referenceSpectrumStartHz ?? 0;
    const spectrumEndHz =
      good?.referenceSpectrumEndHz ?? bad?.referenceSpectrumEndHz ?? 80;
    const spectrumSpan = Math.max(1, spectrumEndHz - spectrumStartHz);
    const spectrumTickStep =
      spectrumSpan <= 40 ? 10 : spectrumSpan <= 100 ? 20 : 50;
    const spectrumCenter =
      Math.round(((spectrumStartHz + spectrumEndHz) / 2) / spectrumTickStep) *
      spectrumTickStep;
    const spectrumHalfTicks = Math.ceil(spectrumSpan / 2 / spectrumTickStep);
    const spectrumTicks = [];
    for (
      let tick = spectrumCenter - spectrumHalfTicks * spectrumTickStep;
      tick <= spectrumEndHz + 1e-6;
      tick += spectrumTickStep
    ) {
      if (tick >= spectrumStartHz - 1e-6) spectrumTicks.push(Math.round(tick));
    }

    const specs = [
      {
        title: "相位参考谱（dB re 1 V²）",
        series: [
          { values: good?.referenceSpectrumDb || [], cls: "good-line" },
          { values: bad?.referenceSpectrumDb || [], cls: "bad-line", dash: "7 4" },
        ],
        xMode: "frequency",
        xMin: spectrumStartHz,
        xMax: spectrumEndHz,
        xTicks: spectrumTicks,
        xLabel: "频率（Hz）",
        unit: "dB re 1 V²",
        includeZero: false,
        skipFirst: true,
      },
      {
        title: "同相循环平均（绝对幅值，mV）",
        series: [
          { values: good?.averageMv || [], cls: "good-line" },
          { values: bad?.averageMv || [], cls: "bad-line", dash: "7 4" },
        ],
        xMode: "phase",
        xTicks: [0, 90, 180, 270, 360],
        xLabel: "相位（°）",
        unit: "mV",
        includeZero: true,
      },
      {
        title: "逐周期残差 RMS（绝对，mV）",
        series: [
          { values: good?.residualRmsByCycleMv || [], cls: "good-line" },
          { values: bad?.residualRmsByCycleMv || [], cls: "bad-line", dash: "7 4" },
        ],
        xMode: "cycle",
        xLabel: "周期序号",
        unit: "mV",
        includeZero: true,
      },
      {
        title: goodSample
          ? `Good 单周期残差 · 第 ${goodSample.cycleIndex} 周期（绝对，mV）`
          : "Good 单周期残差（绝对，mV）",
        series: [{ values: goodSample?.residualMv || [], cls: "good-line" }],
        xMode: "phase",
        xTicks: [0, 90, 180, 270, 360],
        xLabel: "相位（°）",
        unit: "mV",
        includeZero: true,
      },
      {
        title: badSample
          ? `Bad 单周期残差 · 第 ${badSample.cycleIndex} 周期（绝对，mV）`
          : "Bad 单周期残差（绝对，mV）",
        series: [{ values: badSample?.residualMv || [], cls: "bad-line", dash: "7 4" }],
        xMode: "phase",
        xTicks: [0, 90, 180, 270, 360],
        xLabel: "相位（°）",
        unit: "mV",
        includeZero: true,
        emptyText: bad ? "没有可显示的 Bad 单周期残差" : "当前口径没有 Bad 会话",
      },
      {
        title: "固定相位残差 RMS（绝对，mV）",
        series: [
          { values: good?.residualRmsMv || [], cls: "good-line" },
          { values: bad?.residualRmsMv || [], cls: "bad-line", dash: "7 4" },
        ],
        xMode: "phase",
        xTicks: [0, 90, 180, 270, 360],
        xLabel: "相位（°）",
        unit: "mV",
        includeZero: true,
      },
    ];

    const regions = [];
    specs.forEach((spec, panelIndex) => {
      const column = panelIndex % 3;
      const row = Math.floor(panelIndex / 3);
      const panelLeft = margin.left + column * (panelWidth + gapX);
      const panelTop = margin.top + row * (panelHeight + gapY);
      const plotLeft = panelLeft;
      const plotRight = panelLeft + panelWidth;
      const plotTop = panelTop + 28;
      const plotBottom = panelTop + panelHeight - 34;
      const plotHeight = plotBottom - plotTop;
      const maxCycle = Math.max(0, ...spec.series.map((item) => item.values.length));
      const domainArrays = spec.series.map((item) =>
        spec.skipFirst ? item.values.slice(1) : item.values,
      );
      const [minimum, maximum] = numericDomain(domainArrays, spec.includeZero, 0.08);
      const y = (value) =>
        plotBottom - ((value - minimum) / (maximum - minimum || 1)) * plotHeight;
      const xForIndex = (index, count) => {
        if (spec.xMode === "cycle") {
          return plotLeft + (index / Math.max(1, maxCycle - 1)) * panelWidth;
        }
        return plotLeft + (index / Math.max(1, count - 1)) * panelWidth;
      };

      appendAxisText(svg, panelLeft + panelWidth / 2, panelTop + 14, spec.title);
      const step = numericStep(minimum, maximum, 4);
      for (let tick = Math.ceil(minimum / step) * step; tick <= maximum + step * 0.01; tick += step) {
        const tickY = y(tick);
        svg.append(
          svgElement("line", {
            x1: plotLeft,
            y1: tickY,
            x2: plotRight,
            y2: tickY,
            class: Math.abs(tick) < 1e-9 ? "zero-line" : "grid-line",
          }),
        );
        appendAxisText(svg, plotLeft - 8, tickY + 4, axisNumber(tick), "end");
      }
      svg.append(
        svgElement("line", {
          x1: plotLeft,
          y1: plotBottom,
          x2: plotRight,
          y2: plotBottom,
          class: "axis-line",
        }),
      );

      const xTicks =
        spec.xMode === "cycle"
          ? [...new Set([1, Math.max(1, Math.round((maxCycle + 1) / 2)), Math.max(1, maxCycle)])]
          : spec.xTicks;
      for (const tick of xTicks) {
        const tickX =
          spec.xMode === "cycle"
            ? plotLeft + ((tick - 1) / Math.max(1, maxCycle - 1)) * panelWidth
            : plotLeft +
              ((tick - (spec.xMode === "frequency" ? spec.xMin : 0)) /
                (spec.xMode === "frequency" ? spec.xMax - spec.xMin : 360)) *
                panelWidth;
        appendAxisText(svg, tickX, plotBottom + 16, String(tick));
      }
      appendAxisText(svg, panelLeft + panelWidth / 2, panelTop + panelHeight - 7, spec.xLabel);

      let drewAny = false;
      for (const item of spec.series) {
        const points = [];
        item.values.forEach((value, index) => {
          if ((spec.skipFirst && index === 0) || !Number.isFinite(value)) return;
          points.push(`${points.length ? "L" : "M"}${xForIndex(index, item.values.length)},${y(value)}`);
        });
        if (!points.length) continue;
        drewAny = true;
        svg.append(
          svgElement("path", {
            d: points.join(" "),
            class: item.cls,
            ...(item.dash ? { "stroke-dasharray": item.dash } : {}),
          }),
        );
      }
      if (!drewAny) {
        svg.append(
          svgElement(
            "text",
            {
              x: panelLeft + panelWidth / 2,
              y: plotTop + plotHeight / 2,
              "text-anchor": "middle",
              fill: "#91a09f",
              "font-size": 12,
            },
            spec.emptyText || "没有可显示的数据",
          ),
        );
      }

      regions.push({
        title: spec.title,
        left: plotLeft,
        right: plotRight,
        top: plotTop,
        bottom: plotBottom,
        xLabel: spec.xLabel,
        yLabel: "数值",
        x: (pixel) => {
          const ratio = clamp((pixel - plotLeft) / panelWidth, 0, 1);
          if (spec.xMode === "frequency") {
            return `${(spec.xMin + ratio * (spec.xMax - spec.xMin)).toFixed(1)} Hz`;
          }
          if (spec.xMode === "phase") return `${(ratio * 360).toFixed(0)}°`;
          return `第 ${Math.round(1 + ratio * Math.max(0, maxCycle - 1))} 个周期`;
        },
        y: (pixel) =>
          `${axisNumber(inverseLinear(pixel, plotBottom, plotTop, minimum, maximum))} ${spec.unit}`,
      });
    });

    setCoordinateConfig(container, { title: referenceTitle, regions });
    const goodResidualPct = tsaResidualEnergyPercent(good);
    const badResidualPct = tsaResidualEnergyPercent(bad);
    const goodRep = good?.representative;
    const badRep = bad?.representative;
    const goodText = good
      ? `Good ${goodSession?.short || ""}：基于 ${good.segmentsUsed ?? 1} 个完整 10 秒连续段取中位数，${good.frequencyHz.toFixed(2)} Hz、${good.cycles} 个完整周期；原始 RMS ${good.signalRmsMv.toFixed(3)} mV，循环平均 RMS ${good.averageRmsMv.toFixed(3)} mV，同步成分功率占比 ${good.synchronousPct.toFixed(1)}%；残差 RMS ${good.residualRmsMvOverall.toFixed(3)} mV（残差能量占比 ${Number.isFinite(goodResidualPct) ? goodResidualPct.toFixed(1) : "—"}%）；六联曲线取第 ${goodRep?.segmentIndex ?? "—"} 段，示例第 ${goodSample?.cycleIndex ?? "—"} 周期`
      : "Good：无数据";
    const badText = bad
      ? `Bad ${badSession?.short || ""}：基于 ${bad.segmentsUsed ?? 1} 个完整 10 秒连续段取中位数，${bad.frequencyHz.toFixed(2)} Hz、${bad.cycles} 个完整周期；原始 RMS ${bad.signalRmsMv.toFixed(3)} mV，循环平均 RMS ${bad.averageRmsMv.toFixed(3)} mV，同步成分功率占比 ${bad.synchronousPct.toFixed(1)}%；残差 RMS ${bad.residualRmsMvOverall.toFixed(3)} mV（残差能量占比 ${Number.isFinite(badResidualPct) ? badResidualPct.toFixed(1) : "—"}%）；六联曲线取第 ${badRep?.segmentIndex ?? "—"} 段，示例第 ${badSample?.cycleIndex ?? "—"} 周期`
      : "Bad：当前口径没有 Bad 会话";
    elements.tsaRawCaption.textContent = `${goodText}；${badText}。当前参考频点由当前口径/通道的数据频谱确定（${referenceLabel}），不是沿用 Word 的固定 25 Hz。以上 RMS、占比和频率为全部完整 10 秒段的中位数；相位曲线、逐周期曲线和单周期残差来自代表段，代表段选择最接近中位同步占比的那一段，避免跨断档拼接相位。残差 RMS 是绝对 mV，不能单独跨会话当作泄漏强度；请同时看原始信号 RMS、残差能量占比（残差 RMS² ÷ 原始 RMS²）和同步成分功率占比。`;
  }

  function renderTsaSession() {
    const container = elements.tsaSessionChart;
    const sessions = orderedSessions();
    const data = window.VALVE_TSA;
    if (!sessions.length || !data) {
      container.innerHTML = '<div class="chart-empty">没有 TSA 逐次结果。</div>';
      elements.tsaSessionCaption.textContent = "";
      return;
    }
    const hasReferenceData = sessions.some(
      (session) =>
        data[session.id]?.channels?.ch1?.reference ||
        data[session.id]?.channels?.ch2?.reference,
    );
    if (!hasReferenceData) {
      const message =
        data[sessions[0].id]?.reason ||
        "当前口径未提供 TSA 数据。";
      container.innerHTML = `<div class="chart-empty">${escapeHtml(message)}</div>`;
      elements.tsaSessionCaption.textContent = message;
      return;
    }

    const metrics = [
      { key: "averageRmsMv", label: "循环平均 RMS · 绝对", unit: "mV" },
      { key: "residualRmsMvOverall", label: "残差 RMS · 绝对", unit: "mV" },
      { key: "synchronousPct", label: "同步功率占比 · 归一化", unit: "%" },
    ];
    const channels = [
      { id: "ch1", label: "CH1 / AIN1" },
      { id: "ch2", label: "CH2 / AIN2" },
    ];
    const valueFor = (session, channel, metricKey) =>
      data[session.id]?.channels?.[channel]?.reference?.[metricKey];

    const width = Math.max(760, container.clientWidth || 1160);
    const height = 650;
    const margin = { top: 118, right: 22, bottom: 38, left: 64 };
    const gapX = 40;
    const gapY = 28;
    const panelWidth = (width - margin.left - margin.right - gapX * 2) / 3;
    const panelHeight = (height - margin.top - margin.bottom - gapY) / 2;
    const svg = chartSvg(
      container,
      width,
      height,
      "当前口径振动 TSA 逐次结果",
      "上排为 CH1/AIN1，下排为 CH2/AIN2；前两列为绝对 RMS，第三列为归一化同步成分功率占比。",
    );
    svg.append(
      svgElement(
        "text",
        {
          x: margin.left,
          y: 20,
          "text-anchor": "start",
          fill: "#eef4f3",
          "font-weight": 600,
        },
        `${sessions[0].caliber} · 振动 TSA 逐次结果`,
      ),
    );
    svg.append(
      svgElement(
        "text",
        {
          x: margin.left,
          y: 40,
          "text-anchor": "start",
          fill: "#91a09f",
          "font-size": 11.5,
        },
        "前两列为绝对 RMS（mV），会随整体振动幅值放大；第三列为归一化同步占比（%）。残差大不等于泄漏强，请结合原始 RMS 一起判断。",
      ),
    );

    let legendX = margin.left;
    sessions.forEach((session, index) => {
      const color = sessionColor(session, index);
      if (session.state === "Good") {
        svg.append(
          svgElement("polygon", {
            points: `${legendX},64 ${legendX + 5},69 ${legendX},74 ${legendX - 5},69`,
            fill: color,
          }),
        );
      } else {
        svg.append(svgElement("circle", { cx: legendX, cy: 69, r: 4.5, fill: color }));
      }
      appendAxisText(svg, legendX + 9, 73, session.short, "start");
      legendX += 48;
    });
    appendAxisText(svg, width - margin.right, 73, "菱形 = Good · 圆点 = Bad", "end");

    const regions = [];
    channels.forEach((channel, rowIndex) => {
      metrics.forEach((metric, columnIndex) => {
        const panelLeft = margin.left + columnIndex * (panelWidth + gapX);
        const panelTop = margin.top + rowIndex * (panelHeight + gapY);
        const plotLeft = panelLeft;
        const plotRight = panelLeft + panelWidth;
        const plotTop = panelTop + 28;
        const plotBottom = panelTop + panelHeight - 34;
        const plotHeight = plotBottom - plotTop;
        const values = sessions
          .map((session) => valueFor(session, channel.id, metric.key))
          .filter(Number.isFinite);
        const [minimum, maximum] = numericDomain([values], true, 0.12);
        const y = (value) =>
          plotBottom - ((value - minimum) / (maximum - minimum || 1)) * plotHeight;
        const xFor = (index) =>
          plotLeft + ((index + 0.5) / Math.max(1, sessions.length)) * panelWidth;

        appendAxisText(
          svg,
          panelLeft + panelWidth / 2,
          panelTop + 14,
          `${channel.label} · ${metric.label}（${metric.unit}）`,
        );
        const step = numericStep(minimum, maximum, 4);
        for (let tick = Math.ceil(minimum / step) * step; tick <= maximum + step * 0.01; tick += step) {
          const tickY = y(tick);
          svg.append(
            svgElement("line", {
              x1: plotLeft,
              y1: tickY,
              x2: plotRight,
              y2: tickY,
              class: Math.abs(tick) < 1e-9 ? "zero-line" : "grid-line",
            }),
          );
          appendAxisText(svg, plotLeft - 7, tickY + 4, axisNumber(tick), "end");
        }
        svg.append(
          svgElement("line", {
            x1: plotLeft,
            y1: plotBottom,
            x2: plotRight,
            y2: plotBottom,
            class: "axis-line",
          }),
        );

        const firstBad = sessions.findIndex((session) => session.state === "Bad");
        if (firstBad > 0) {
          const dividerX = plotLeft + (firstBad / sessions.length) * panelWidth;
          svg.append(
            svgElement("line", {
              x1: dividerX,
              y1: plotTop,
              x2: dividerX,
              y2: plotBottom,
              class: "grid-line",
            }),
          );
        }

        sessions.forEach((session, sessionIndex) => {
          const value = valueFor(session, channel.id, metric.key);
          const color = sessionColor(session, sessionIndex);
          const pointX = xFor(sessionIndex);
          appendAxisText(svg, pointX, plotBottom + 16, session.short);
          if (!Number.isFinite(value)) return;
          const pointY = y(value);
          const marker =
            session.state === "Good"
              ? svgElement("polygon", {
                points: `${pointX},${pointY - 6} ${pointX + 6},${pointY} ${pointX},${pointY + 6} ${pointX - 6},${pointY}`,
                fill: color,
                stroke: "#0f161b",
                "stroke-width": 1,
              })
              : svgElement("circle", {
                cx: pointX,
                cy: pointY,
                r: 5,
                fill: color,
                stroke: "#0f161b",
                "stroke-width": 1,
              });
          const raw = data[session.id]?.channels?.[channel.id]?.reference;
          const residualPct = tsaResidualEnergyPercent(raw);
          marker.append(
            svgElement(
              "title",
              {},
              `${session.short} · ${session.state} · ${channel.id.toUpperCase()} · ${metric.label}：${value.toFixed(
                metric.unit === "%" ? 2 : 3,
              )} ${metric.unit}；原始 RMS ${raw?.signalRmsMv?.toFixed(3) ?? "—"} mV；残差能量占比 ${
                Number.isFinite(residualPct) ? residualPct.toFixed(1) : "—"
              }%`,
            ),
          );
          svg.append(marker);
        });

        regions.push({
          title: `${channel.label} · ${metric.label}`,
          left: plotLeft,
          right: plotRight,
          top: plotTop,
          bottom: plotBottom,
          xLabel: "会话",
          yLabel: metric.label,
          x: (pixel) => {
            const index = clamp(
              Math.floor(((pixel - plotLeft) / panelWidth) * sessions.length),
              0,
              sessions.length - 1,
            );
            return `${sessions[index].short} · ${sessions[index].state}`;
          },
          y: (pixel, pixelX) => {
            const index = clamp(
              Math.floor(((pixelX - plotLeft) / panelWidth) * sessions.length),
              0,
              sessions.length - 1,
            );
            const value = valueFor(sessions[index], channel.id, metric.key);
            return Number.isFinite(value)
              ? `${value.toFixed(metric.unit === "%" ? 2 : 3)} ${metric.unit}`
              : "—";
          },
          extra: (pixelX) => {
            const index = clamp(
              Math.floor(((pixelX - plotLeft) / panelWidth) * sessions.length),
              0,
              sessions.length - 1,
            );
            const raw = data[sessions[index].id]?.channels?.[channel.id]?.reference;
            const residualPct = tsaResidualEnergyPercent(raw);
            return [
              [
                "参与段数",
                Number.isFinite(raw?.segmentsUsed)
                  ? `${raw.segmentsUsed} 个完整 10 秒段`
                  : "—",
              ],
              [
                "原始 RMS",
                Number.isFinite(raw?.signalRmsMv)
                  ? `${raw.signalRmsMv.toFixed(3)} mV`
                  : "—",
              ],
              [
                "残差能量占比",
                Number.isFinite(residualPct) ? `${residualPct.toFixed(1)}%` : "—",
              ],
              [
                "同步功率占比",
                Number.isFinite(raw?.synchronousPct)
                  ? `${raw.synchronousPct.toFixed(1)}%`
                  : "—",
              ],
            ];
          },
        });
      });
    });

    setCoordinateConfig(container, { title: "当前口径振动 TSA 逐次结果", regions });
    const goodCount = sessions.filter((session) => session.state === "Good").length;
    const badCount = sessions.length - goodCount;
    elements.tsaSessionCaption.textContent = `${sessions[0].caliber}：每个点来自一次会话所有完整 10 秒连续段的中位数，按当前口径/通道的数据驱动参考频点逐段选峰做相位平均后再取中位数。当前口径有 Good ${goodCount} 次、Bad ${badCount} 次。前两列循环平均 RMS、残差 RMS 是绝对 mV，会随原始信号整体幅值放大；第三列同步成分功率占比 = 循环平均波形均方 ÷ 原波形均方 × 100%，是归一化指标。残差能量占比 = 残差 RMS² ÷ 原始信号 RMS² × 100%。`;
  }

  function renderTsaCross() {
    const groups = DATA.calibers.map((caliber) => ({
      caliber,
      sessions: DATA.sessions
        .filter((session) => session.caliberId === caliber.id)
        .map((session) => ({
          session,
          raw: window.VALVE_TSA?.[session.id]?.channels?.[state.channel]?.reference,
        }))
        .filter((item) => item.raw),
    })).filter((group) => group.sessions.length);
    if (!groups.length) {
      elements.tsaCrossChart.innerHTML = '<div class="chart-empty">没有跨口径 TSA 数据。</div>';
      return;
    }
    const metrics = [
      { key: "averageRmsMv", title: "循环平均 RMS（绝对·mV·对数轴）", unit: "mV", logScale: true },
      { key: "residualRmsMvOverall", title: "残差 RMS（绝对·mV·对数轴）", unit: "mV", logScale: true },
      { key: "synchronousPct", title: "同步成分功率占比（归一化，%）", unit: "%", logScale: false },
    ];
    const width = Math.max(760, elements.tsaCrossChart.clientWidth || 1200);
    const height = 470;
    const margin = { top: 84, right: 22, bottom: 90, left: 62 };
    const gap = 40;
    const panelWidth = (width - margin.left - margin.right - gap * 2) / 3;
    const plotHeight = height - margin.top - margin.bottom;
    const svg = chartSvg(
      elements.tsaCrossChart,
      width,
      height,
      "跨口径振动 TSA 结果",
      "前两图使用对数纵轴显示绝对 RMS（mV），第三图使用线性纵轴显示归一化同步成分功率占比（%）。",
    );
    const groupColors = [
      "rgba(100, 200, 155, 0.12)",
      "rgba(91, 149, 205, 0.14)",
      "rgba(230, 185, 93, 0.12)",
      "rgba(176, 137, 218, 0.13)",
    ];
    const regions = [];
    const totalSessionCount = groups.reduce((sum, group) => sum + group.sessions.length, 0);
    const sessionLegend = [
      ["G1", "#32d6ff", true],
      ["G2", "#58e08f", true],
      ["B1", "#ff5f57", false],
      ["B2", "#ffb020", false],
      ["B3", "#bd72ff", false],
      ["B4", "#ff68b2", false],
    ];
    sessionLegend.forEach(([label, color, isGood], index) => {
      const x = margin.left + index * 78;
      if (isGood) {
        svg.append(
          svgElement("polygon", {
            points: `${x},13 ${x + 6},19 ${x},25 ${x - 6},19`,
            fill: color,
          }),
        );
      } else {
        svg.append(svgElement("circle", { cx: x, cy: 19, r: 5.5, fill: color }));
      }
      appendAxisText(svg, x + 11, 23, label, "start");
    });
    svg.append(
      svgElement("polygon", {
        points: `${margin.left},39 ${margin.left + 6},45 ${margin.left},51 ${margin.left - 6},45`,
        class: "good-mark",
      }),
    );
    appendAxisText(svg, margin.left + 12, 49, "Good（菱形）", "start");
    svg.append(svgElement("circle", { cx: margin.left + 112, cy: 45, r: 5, class: "bad-mark" }));
    appendAxisText(svg, margin.left + 122, 49, "Bad（圆点）", "start");
    appendAxisText(
      svg,
      width - margin.right,
      49,
      "前两图为对数纵轴（mV） · 第三图为线性纵轴（%）",
      "end",
    );
    metrics.forEach((metric, metricIndex) => {
      const panelLeft = margin.left + metricIndex * (panelWidth + gap);
      const values = groups.flatMap((group) => group.sessions.map((item) => item.raw[metric.key])).filter(Number.isFinite);
      let minimum;
      let maximum;
      let y;
      let yTicks;
      if (metric.logScale) {
        const positiveValues = values.filter((value) => value > 0);
        const dataMinimum = Math.min(...(positiveValues.length ? positiveValues : [0.01]));
        const dataMaximum = Math.max(...(positiveValues.length ? positiveValues : [1]));
        const minimumExponent = Math.floor(Math.log10(dataMinimum));
        const maximumExponent = Math.max(
          minimumExponent + 1,
          Math.ceil(Math.log10(dataMaximum)),
        );
        minimum = 10 ** minimumExponent;
        maximum = 10 ** maximumExponent;
        const logMinimum = Math.log10(minimum);
        const logMaximum = Math.log10(maximum);
        y = (value) =>
          margin.top +
          plotHeight -
          ((Math.log10(clamp(value, minimum, maximum)) - logMinimum) /
            (logMaximum - logMinimum || 1)) *
            plotHeight;
        yTicks = Array.from(
          { length: maximumExponent - minimumExponent + 1 },
          (_, tickIndex) => 10 ** (minimumExponent + tickIndex),
        );
      } else {
        minimum = 0;
        maximum = Math.max(...values, 0.01) * 1.12;
        y = (value) =>
          margin.top + plotHeight - ((value - minimum) / (maximum - minimum || 1)) * plotHeight;
        yTicks = Array.from(
          { length: 6 },
          (_, tickIndex) => minimum + ((maximum - minimum) * tickIndex) / 5,
        );
      }
      let cursor = 0;
      const layouts = groups.map((group) => {
        const width = panelWidth * (group.sessions.length / totalSessionCount);
        const layout = {
          left: panelLeft + cursor,
          width,
          slot: width / Math.max(group.sessions.length + 1, 2),
        };
        cursor += width;
        return layout;
      });
      const nearestAtPixel = (pixel) => {
        const groupIndex = layouts.findIndex(
          (layout) => pixel >= layout.left && pixel <= layout.left + layout.width,
        );
        if (groupIndex < 0) return null;
        const group = groups[groupIndex];
        const layout = layouts[groupIndex];
        const sessionIndex = clamp(
          Math.round((pixel - layout.left) / layout.slot) - 1,
          0,
          group.sessions.length - 1,
        );
        return { group, item: group.sessions[sessionIndex], sessionIndex };
      };
      groups.forEach((group, groupIndex) => {
        const layout = layouts[groupIndex];
        svg.append(
          svgElement("rect", {
            x: layout.left,
            y: margin.top,
            width: layout.width,
            height: plotHeight,
            fill: groupColors[groupIndex % groupColors.length],
          }),
        );
      });
      yTicks.forEach((tickValue) => {
        const tickY = y(tickValue);
        svg.append(
          svgElement("line", {
            x1: panelLeft, y1: tickY, x2: panelLeft + panelWidth, y2: tickY, class: "grid-line",
          }),
        );
        const tickLabel = metric.logScale
          ? tickValue >= 1
            ? String(Math.round(tickValue))
            : tickValue.toFixed(Math.max(1, Math.round(-Math.log10(tickValue))))
          : tickValue.toFixed(1);
        appendAxisText(svg, panelLeft - 7, tickY + 4, tickLabel, "end");
      });
      appendAxisText(svg, panelLeft + panelWidth / 2, 74, metric.title);
      appendAxisText(svg, panelLeft + panelWidth / 2, height - 5, "口径 / 会话");
      regions.push({
        title: metric.title, left: panelLeft, right: panelLeft + panelWidth, top: margin.top, bottom: margin.top + plotHeight,
        xLabel: "口径 / 会话", yLabel: metric.title,
        x: (pixel) => {
          const nearest = nearestAtPixel(pixel);
          if (!nearest) return "—";
          return `${nearest.group.caliber.label} · ${nearest.item.session.short} · ${nearest.item.session.state}`;
        },
        y: (pixel, pixelX) => {
          const nearest = nearestAtPixel(pixelX);
          const value = nearest?.item.raw[metric.key];
          if (Number.isFinite(value)) {
            return `${value.toFixed(metric.unit === "%" ? 2 : 3)} ${metric.unit}`;
          }
          if (metric.logScale) {
            const pointerValue =
              10 **
              inverseLinear(
                pixel,
                margin.top + plotHeight,
                margin.top,
                Math.log10(minimum),
                Math.log10(maximum),
              );
            return `${pointerValue.toPrecision(3)} ${metric.unit}`;
          }
          return `${inverseLinear(pixel, margin.top + plotHeight, margin.top, minimum, maximum).toFixed(3)} ${metric.unit}`;
        },
        extra: (pixelX) => {
          const nearest = nearestAtPixel(pixelX);
          if (!nearest) return [];
          const raw = nearest.item.raw;
          const residualPct = tsaResidualEnergyPercent(raw);
          return [
            [
              "参与段数",
              Number.isFinite(raw.segmentsUsed)
                ? `${raw.segmentsUsed} 个完整 10 秒段`
                : "—",
            ],
            ["原始 RMS", `${raw.signalRmsMv.toFixed(3)} mV`],
            [
              "残差能量占比",
              Number.isFinite(residualPct) ? `${residualPct.toFixed(1)}%` : "—",
            ],
          ];
        },
      });
      groups.forEach((group, groupIndex) => {
        const layout = layouts[groupIndex];
        const groupLeft = layout.left;
        const groupWidth = layout.width;
        if (groupIndex) {
          svg.append(
            svgElement("line", {
              x1: groupLeft, y1: margin.top, x2: groupLeft, y2: margin.top + plotHeight, class: "grid-line",
            }),
          );
        }
        const slot = layout.slot;
        group.sessions.forEach((item, sessionIndex) => {
          const value = item.raw[metric.key];
          if (!Number.isFinite(value)) return;
          const centerX = groupLeft + slot * (sessionIndex + 1);
          const centerY = y(value);
          const color = sessionColor(item.session, sessionIndex);
          const residualPct = tsaResidualEnergyPercent(item.raw);
          const detail = `${metric.title}：${value.toFixed(metric.unit === "%" ? 2 : 3)} ${metric.unit}；参与 ${item.raw.segmentsUsed ?? 1} 个完整 10 秒段；原始 RMS ${item.raw.signalRmsMv.toFixed(3)} mV；残差能量占比 ${
            Number.isFinite(residualPct) ? residualPct.toFixed(1) : "—"
          }%`;
          if (item.session.state === "Good") {
            const point = svgElement("polygon", {
              points: `${centerX},${centerY - 5} ${centerX + 5},${centerY} ${centerX},${centerY + 5} ${centerX - 5},${centerY}`,
              fill: color,
            });
            point.append(
              svgElement("title", {}, `${group.caliber.label} · ${item.session.short} · Good · ${detail}`),
            );
            svg.append(point);
          } else {
            const point = svgElement("circle", { cx: centerX, cy: centerY, r: 4.5, fill: color });
            point.append(
              svgElement("title", {}, `${group.caliber.label} · ${item.session.short} · Bad · ${detail}`),
            );
            svg.append(point);
          }
          appendAxisText(svg, centerX, height - 60, item.session.short, "middle");
        });
        svg.append(
          svgElement(
            "text",
            {
              x: groupLeft + groupWidth / 2, y: height - (groupIndex % 2 === 0 ? 34 : 18), "text-anchor": "middle",
              fill: "#b9c6c4", "font-size": 11,
            },
            group.caliber.label,
          ),
        );
      });
    });
    setCoordinateConfig(elements.tsaCrossChart, { title: "跨口径振动 TSA 结果", regions });
    elements.tsaCrossCaption.textContent = `当前通道为 ${
      state.channel === "ch1" ? "CH1 / AIN1" : "CH2 / AIN2"
    }。各口径/通道参考频点由当前数据频谱选择：DN65 约 25 Hz、DN100 约 249 Hz、DN125 弯角约 14 Hz；DN125 直通未找到稳定窄带频点，因此未纳入。每个点是一整次会话，取该会话全部完整 10 秒连续段的中位数；悬停可查看参与段数、原始 RMS 和残差能量占比。前两图为绝对 RMS（mV），使用对数纵轴；第三图同步成分功率占比使用线性百分比纵轴。该图为探索性附图，不作为报告判别结论。`;
  }

  function heatColorScaled(value, maximum) {
    const bounded = clamp(value, -maximum, maximum);
    if (bounded >= 0) {
      const t = bounded / maximum;
      return `rgb(${Math.round(80 + 145 * t)}, ${Math.round(105 - 5 * t)}, ${Math.round(120 - 35 * t)})`;
    }
    const t = -bounded / maximum;
    return `rgb(${Math.round(80 - 25 * t)}, ${Math.round(105 + 20 * t)}, ${Math.round(120 + 48 * t)})`;
  }

  function renderSessionPowerHeatmap() {
    const container = elements.sessionPowerHeatmapChart;
    const psd = window.VALVE_PSDWORD;
    const sessions = orderedSessions();
    const edges = psd?.vibrationBandEdgesHz || [];
    if (!psd?.sessions || !sessions.length || !edges.length) {
      container.innerHTML = '<div class="chart-empty">没有会话级振动分带数据。</div>';
      elements.sessionPowerHeatmapCaption.textContent = "";
      return;
    }

    const powerFor = (sessionId, channel, band) =>
      psd.sessions[sessionId]?.vibrationBands?.[channel]?.powerV2?.[band];
    const mode = state.sessionPowerCompareMode === "pair" ? "pair" : "group";
    elements.sessionPowerGoodSelect.disabled = mode !== "pair";
    elements.sessionPowerBadSelect.disabled = mode !== "pair" || !sessions.some((s) => s.state === "Bad");
    const goodSessions = sessions.filter((session) => session.state === "Good");
    const badSessions = sessions.filter((session) => session.state === "Bad");
    const selectedGood = SESSION_BY_ID.get(state.pairs.sessionPower.goodId);
    const selectedBad = SESSION_BY_ID.get(state.pairs.sessionPower.badId);
    if ((mode === "pair" && !selectedGood) || (mode === "group" && !goodSessions.length)) {
      const message = "当前口径缺少可显示的 Good 会话。";
      container.innerHTML = `<div class="chart-empty">${escapeHtml(message)}</div>`;
      elements.sessionPowerHeatmapCaption.textContent = message;
      return;
    }
    const baselines = {};
    const badMedians = {};
    for (const channel of ["ch1", "ch2"]) {
      const goodBands = goodSessions
        .map((session) => psd.sessions[session.id]?.vibrationBands?.[channel]?.powerV2 || [])
        .filter((values) => values.length === edges.length);
      baselines[channel] = edges.map((_, band) =>
        median(goodBands.map((values) => values[band])),
      );
      const badBands = badSessions
        .map((session) => psd.sessions[session.id]?.vibrationBands?.[channel]?.powerV2 || [])
        .filter((values) => values.length === edges.length);
      badMedians[channel] = edges.map((_, band) =>
        badBands.length ? median(badBands.map((values) => values[band])) : null,
      );
    }
    const displayRows = [];
    if (mode === "pair") {
      displayRows.push({
        label: `Good · ${selectedGood.short}（基线）`,
        state: "Good",
        kind: "pairGood",
      });
      if (selectedBad) {
        displayRows.push({
          label: `Bad · ${selectedBad.short}`,
          state: "Bad",
          kind: "pairBad",
        });
      }
    } else {
      displayRows.push({
        label: `Good整体（${goodSessions.length}次中位）`,
        state: "Good",
        kind: "groupGood",
      });
      if (badSessions.length) {
        displayRows.push({
          label: `Bad整体（${badSessions.length}次中位）`,
          state: "Bad",
          kind: "groupBad",
        });
      }
    }

    const width = Math.max(640, container.clientWidth || 1020);
    const rowHeight = 56;
    const margin = { top: 84, right: 92, bottom: 48, left: 196 };
    const gap = 24;
    const panelWidth = (width - margin.left - margin.right - gap) / 2;
    const plotHeight = displayRows.length * rowHeight;
    const height = margin.top + plotHeight + margin.bottom;
    container.classList.add("is-compact");
    const svg = chartSvg(
      container,
      width,
      height,
      "会话级双通道 1 kHz 振动功率差热图",
      mode === "pair"
        ? "显示选定 Good 与 Bad 会话的 1 kHz 带功率，Bad 以选定 Good 为基线显示 dB 差。"
        : "显示全部 Good 会话合成的整体与全部 Bad 会话合成的整体，Bad整体以Good整体为基线显示 dB 差。",
    );
    svg.append(
      svgElement(
        "text",
        {
          x: margin.left,
          y: 20,
          "text-anchor": "start",
          fill: "#eef4f3",
          "font-weight": 600,
        },
        `${sessions[0].caliber} · ${
          mode === "pair"
            ? `${selectedGood.short}（Good） vs ${selectedBad ? selectedBad.short : "无 Bad"}（Bad）`
            : `Good整体（${goodSessions.length}次） vs Bad整体（${badSessions.length}次）`
        }`,
      ),
    );
    const channels = [
      { id: "ch1", label: "CH1 / AIN1" },
      { id: "ch2", label: "CH2 / AIN2" },
    ];
    const bandLabel = (band) => {
      const [low, high] = edges[band];
      return band === edges.length - 1
        ? "25–25.6 kHz"
        : `${low / 1000}–${high / 1000} kHz`;
    };
    const firstBad = displayRows.length > 1 ? 1 : -1;

    const scaleX = width - 138;
    for (let index = 0; index < 5; index += 1) {
      const value = -15 + (index * 30) / 4;
      svg.append(
        svgElement("rect", {
          x: scaleX + index * 17,
          y: 12,
          width: 17,
          height: 8,
          fill: heatColorScaled(value, 15),
        }),
      );
    }
    appendAxisText(svg, scaleX - 5, 20, "−15", "end");
    appendAxisText(svg, scaleX + 88, 20, "+15 dB", "start");

    displayRows.forEach((row, rowIndex) => {
      appendAxisText(
        svg,
        margin.left - 12,
        margin.top + rowIndex * rowHeight + rowHeight / 2 + 4,
        row.label,
        "end",
      );
    });

    const detailsFor = (row, channelId, band) => {
      const goodPower =
        mode === "pair"
          ? powerFor(selectedGood.id, channelId, band)
          : baselines[channelId][band];
      if (row.kind === "pairGood" || row.kind === "groupGood") {
        return {
          goodPower,
          badPower: goodPower,
          difference: 0,
        };
      }
      const badPower =
        row.kind === "pairBad"
          ? powerFor(selectedBad.id, channelId, band)
          : badMedians[channelId][band];
      return {
        goodPower,
        badPower,
        difference: toDb(badPower, goodPower),
      };
    };

    const regions = [];
    channels.forEach((channel, panelIndex) => {
      const panelLeft = margin.left + panelIndex * (panelWidth + gap);
      const panelRight = panelLeft + panelWidth;
      appendAxisText(svg, panelLeft + panelWidth / 2, 52, channel.label);

      displayRows.forEach((row, rowIndex) => {
        const rowTop = margin.top + rowIndex * rowHeight;
        svg.append(
          svgElement("rect", {
            x: panelLeft,
            y: rowTop,
            width: panelWidth,
            height: rowHeight - 1,
            fill:
              row.state === "Good"
                ? "rgba(100,200,155,0.025)"
                : row.state === "Bad"
                  ? "rgba(237,129,114,0.035)"
                  : "rgba(120,160,200,0.045)",
          }),
        );
        edges.forEach((edge, band) => {
          const x0 = panelLeft + (edge[0] / 25_600) * panelWidth;
          const x1 = panelLeft + (edge[1] / 25_600) * panelWidth;
          const detail = detailsFor(row, channel.id, band);
          const difference = detail.difference;
          const cell = svgElement("rect", {
            x: x0,
            y: rowTop,
            width: Math.max(1, x1 - x0 + 0.4),
            height: rowHeight - 1,
            fill: Number.isFinite(difference)
              ? heatColorScaled(clamp(difference, -15, 15), 15)
              : "#25323a",
          });
          const absoluteText = (value) =>
            Number.isFinite(powerDb(value))
              ? `${powerDb(value).toFixed(2)} dB re 1 V²`
              : "—";
          const tooltip =
            row.kind === "pairGood"
              ? `${selectedGood.short} Good（基线） · ${channel.label} · ${bandLabel(band)}：0.0 dB（绝对带功率 ${absoluteText(detail.goodPower)}）`
              : row.kind === "pairBad"
                ? `${selectedBad.short} Bad 相对 ${selectedGood.short} Good · ${channel.label} · ${bandLabel(band)}：${
                    Number.isFinite(difference) ? formatDb(difference) : "无数据"
                  }（Good ${absoluteText(detail.goodPower)}；Bad ${absoluteText(detail.badPower)}）`
                : row.kind === "groupGood"
                  ? `Good整体（${goodSessions.length}次中位，基线） · ${channel.label} · ${bandLabel(band)}：0.0 dB（绝对带功率 ${absoluteText(detail.goodPower)}）`
                  : `Bad整体（${badSessions.length}次中位）相对Good整体 · ${channel.label} · ${bandLabel(band)}：${
                      Number.isFinite(difference) ? formatDb(difference) : "无数据"
                    }（Good整体 ${absoluteText(detail.goodPower)}；Bad整体 ${absoluteText(detail.badPower)}）`;
          cell.append(
            svgElement("title", {}, tooltip),
          );
          svg.append(cell);
        });
      });

      if (firstBad > 0) {
        const separatorY = margin.top + firstBad * rowHeight;
        svg.append(
          svgElement("line", {
            x1: panelLeft,
            y1: separatorY,
            x2: panelRight,
            y2: separatorY,
            class: "zero-line",
          }),
        );
      }
      for (let frequency = 0; frequency <= 25; frequency += 5) {
        appendAxisText(
          svg,
          panelLeft + (frequency / 25.6) * panelWidth,
          height - 25,
          `${frequency}k`,
          frequency === 0 ? "start" : "middle",
        );
      }
      appendAxisText(svg, panelLeft + panelWidth / 2, height - 7, "振动频率（kHz）");

      regions.push({
        title: `${channel.label} · ${
          mode === "pair" ? "单会话 Good / Bad" : "Good整体 / Bad整体"
        }`,
        left: panelLeft,
        right: panelRight,
        top: margin.top,
        bottom: margin.top + plotHeight,
        xLabel: "频率",
        yLabel: mode === "pair" ? "单会话" : "整体",
        x: (pixel) => {
          const frequency = clamp((pixel - panelLeft) / panelWidth, 0, 1) * 25.6;
          const band =
            frequency >= 25 ? edges.length - 1 : clamp(Math.floor(frequency), 0, edges.length - 1);
          return bandLabel(band);
        },
        y: (pixel) => {
          const rowIndex = clamp(
            Math.floor((pixel - margin.top) / rowHeight),
            0,
            displayRows.length - 1,
          );
          return displayRows[rowIndex].label;
        },
        extra: (pixelX, pixelY) => {
          const frequency = clamp((pixelX - panelLeft) / panelWidth, 0, 1) * 25.6;
          const band =
            frequency >= 25 ? edges.length - 1 : clamp(Math.floor(frequency), 0, edges.length - 1);
          const rowIndex = clamp(
            Math.floor((pixelY - margin.top) / rowHeight),
            0,
            displayRows.length - 1,
          );
          const row = displayRows[rowIndex];
          const detail = detailsFor(row, channel.id, band);
          const absoluteValue = (value) =>
            Number.isFinite(powerDb(value))
              ? `${powerDb(value).toFixed(2)} dB re 1 V²`
              : "—";
          if (row.kind === "pairGood" || row.kind === "groupGood") {
            return [
              [
                row.kind === "pairGood"
                  ? `${selectedGood.short} Good 带功率`
                  : "Good整体带功率",
                absoluteValue(detail.goodPower),
              ],
              ["基线差", "0.0 dB"],
            ];
          }
          return [
            [
              row.kind === "pairBad"
                ? `${selectedBad.short} Bad 带功率`
                : "Bad整体带功率",
              absoluteValue(detail.badPower),
            ],
            [
              row.kind === "pairBad"
                ? `${selectedGood.short} Good 基线`
                : "Good整体基线",
              absoluteValue(detail.goodPower),
            ],
            [
              "Bad − Good",
              formatDb(detail.difference),
            ],
          ];
        },
      });
    });

    setCoordinateConfig(container, {
      title:
        mode === "pair"
          ? "单会话功率差热图"
          : "Good整体 / Bad整体功率差热图",
      regions,
    });
    const goodCount = goodSessions.length;
    const badCount = sessions.length - goodCount;
    const methodText =
      "每个会话取第一段完整 10 秒连续振动数据，使用完整 10 秒 Hann 窗，将 PSD 在 0–25.6 kHz 按 1 kHz 积分（末段 25–25.6 kHz）。左图为 CH1/AIN1，右图为 CH2/AIN2；色标截断为 ±15 dB。";
    elements.sessionPowerHeatmapCaption.textContent =
      mode === "pair"
        ? `${sessions[0].caliber}：${methodText}当前为单会话对比：以上方 ${selectedGood.short}（Good）为基线，下方显示 ${
            selectedBad ? `${selectedBad.short}（Bad）` : "无 Bad"
          } 的 1 kHz 功率差；红色表示 Bad 更高，蓝色表示 Bad 更低。`
        : `${sessions[0].caliber}：${methodText}当前为完整组对比：先把当前口径全部 ${goodCount} 次 Good 合成为 Good整体，再把全部 ${badCount} 次 Bad 合成为 Bad整体；每个 1 kHz 频带先对组内线性功率取中位数。Good整体为基线，Bad整体行显示 Bad整体相对 Good整体 的 dB 差；红色表示 Bad整体更高，蓝色表示 Bad整体更低。`;
  }

  function renderLowPeakNotch() {
    const container = elements.lowPeakNotchChart;
    const psd = window.VALVE_PSDWORD;
    const sessions = orderedSessions();
    const goodSessions = sessions.filter((session) => session.state === "Good");
    if (!psd?.sessions || !sessions.length || !goodSessions.length) {
      container.innerHTML = '<div class="chart-empty">当前口径没有 Good 会话，无法计算扣峰前后相对值。</div>';
      elements.lowPeakNotchCaption.textContent = "";
      return;
    }

    const meta = psd.lowPeakNotchMeta || {
      windowSeconds: 1,
      windowsPerSession: 10,
      removedHz: [[22, 28], [48, 52]],
    };
    const removedText = (meta.removedHz || [[22, 28], [48, 52]])
      .map(([low, high]) => `${low}–${high} Hz`)
      .join("、");
    const entryFor = (session, channel) => psd.sessions[session.id]?.lowPeakNotch?.[channel];
    const baseline = {};
    for (const channel of ["ch1", "ch2"]) {
      for (const key of ["beforeV2", "afterV2"]) {
        const values = goodSessions
          .map((session) => entryFor(session, channel)?.[key])
          .filter((value) => Number.isFinite(value) && value > 0);
        baseline[`${channel}_${key}`] = values.length ? Math.max(...values) : null;
      }
    }

    const width = Math.max(740, container.clientWidth || 1080);
    const height = 600;
    const margin = { top: 98, right: 24, bottom: 42, left: 66 };
    const gapX = 46;
    const gapY = 28;
    const panelWidth = (width - margin.left - margin.right - gapX) / 2;
    const panelHeight = (height - margin.top - margin.bottom - gapY) / 2;
    const svg = chartSvg(
      container,
      width,
      height,
      "0–1 kHz 扣除 25/50 Hz 邻域前后对照",
      "四个面板分别为 CH1/CH2 在扣峰前与扣除 22–28 Hz、48–52 Hz 后的相对功率。",
    );
    svg.append(
      svgElement(
        "text",
        {
          x: margin.left,
          y: 20,
          "text-anchor": "start",
          fill: "#eef4f3",
          "font-weight": 600,
        },
        `${sessions[0].caliber} · 0–1 kHz 扣除 25/50 Hz 邻域对照`,
      ),
    );

    let legendX = margin.left;
    sessions.forEach((session, index) => {
      const color = sessionColor(session, index);
      if (session.state === "Good") {
        svg.append(
          svgElement("polygon", {
            points: `${legendX},44 ${legendX + 5},49 ${legendX},54 ${legendX - 5},49`,
            fill: color,
          }),
        );
      } else {
        svg.append(svgElement("circle", { cx: legendX, cy: 49, r: 4.5, fill: color }));
      }
      appendAxisText(svg, legendX + 9, 53, session.short, "start");
      legendX += 48;
    });
    appendAxisText(svg, width - margin.right, 53, "菱形 = Good · 圆点 = Bad", "end");

    const panels = [
      { channel: "ch1", key: "beforeV2", title: "CH1 · 0–1 kHz 扣峰前（dB）" },
      { channel: "ch1", key: "afterV2", title: `CH1 · 扣除 ${removedText}（dB）` },
      { channel: "ch2", key: "beforeV2", title: "CH2 · 0–1 kHz 扣峰前（dB）" },
      { channel: "ch2", key: "afterV2", title: `CH2 · 扣除 ${removedText}（dB）` },
    ];
    const regions = [];
    panels.forEach((panel, panelIndex) => {
      const column = panelIndex % 2;
      const row = Math.floor(panelIndex / 2);
      const panelLeft = margin.left + column * (panelWidth + gapX);
      const panelTop = margin.top + row * (panelHeight + gapY);
      const plotLeft = panelLeft;
      const plotRight = panelLeft + panelWidth;
      const plotTop = panelTop + 28;
      const plotBottom = panelTop + panelHeight - 34;
      const plotHeight = plotBottom - plotTop;
      const base = baseline[`${panel.channel}_${panel.key}`];
      const points = sessions.map((session, index) => {
        const value = entryFor(session, panel.channel)?.[panel.key];
        return {
          session,
          index,
          value,
          relativeDb: toDb(value, base),
        };
      });
      const [minimum, maximum] = numericDomain(
        [points.map((point) => point.relativeDb), [0]],
        true,
        0.12,
      );
      const y = (value) =>
        plotBottom - ((value - minimum) / (maximum - minimum || 1)) * plotHeight;
      const xFor = (index) =>
        plotLeft + ((index + 0.5) / Math.max(1, sessions.length)) * panelWidth;

      appendAxisText(svg, panelLeft + panelWidth / 2, panelTop + 14, panel.title);
      const step = numericStep(minimum, maximum, 4);
      for (let tick = Math.ceil(minimum / step) * step; tick <= maximum + step * 0.01; tick += step) {
        const tickY = y(tick);
        svg.append(
          svgElement("line", {
            x1: plotLeft,
            y1: tickY,
            x2: plotRight,
            y2: tickY,
            class: Math.abs(tick) < 1e-9 ? "zero-line" : "grid-line",
          }),
        );
        appendAxisText(svg, plotLeft - 7, tickY + 4, axisNumber(tick), "end");
      }
      svg.append(
        svgElement("line", {
          x1: plotLeft,
          y1: plotBottom,
          x2: plotRight,
          y2: plotBottom,
          class: "axis-line",
        }),
      );

      const firstBad = sessions.findIndex((session) => session.state === "Bad");
      if (firstBad > 0) {
        const dividerX = plotLeft + (firstBad / sessions.length) * panelWidth;
        svg.append(
          svgElement("line", {
            x1: dividerX,
            y1: plotTop,
            x2: dividerX,
            y2: plotBottom,
            class: "grid-line",
          }),
        );
      }

      points.forEach((point) => {
        const pointX = xFor(point.index);
        appendAxisText(svg, pointX, plotBottom + 16, point.session.short);
        if (!Number.isFinite(point.relativeDb)) return;
        const color = sessionColor(point.session, point.index);
        const pointY = y(point.relativeDb);
        const marker =
          point.session.state === "Good"
            ? svgElement("polygon", {
                points: `${pointX},${pointY - 6} ${pointX + 6},${pointY} ${pointX},${pointY + 6} ${pointX - 6},${pointY}`,
                fill: color,
                stroke: "#0f161b",
                "stroke-width": 1,
              })
            : svgElement("circle", {
                cx: pointX,
                cy: pointY,
                r: 5,
                fill: color,
                stroke: "#0f161b",
                "stroke-width": 1,
              });
        marker.append(
          svgElement(
            "title",
            {},
            `${point.session.short} · ${point.session.state} · ${panel.title}：${formatDb(point.relativeDb)}（${formatValue(point.value, "power")}）`,
          ),
        );
        svg.append(marker);
      });

      regions.push({
        title: panel.title,
        left: plotLeft,
        right: plotRight,
        top: plotTop,
        bottom: plotBottom,
        xLabel: "会话",
        yLabel: "相对较高 Good",
        x: (pixel) => {
          const index = clamp(
            Math.floor(((pixel - plotLeft) / panelWidth) * sessions.length),
            0,
            sessions.length - 1,
          );
          return `${sessions[index].short} · ${sessions[index].state}`;
        },
        y: (pixel, pixelX) => {
          const index = clamp(
            Math.floor(((pixelX - plotLeft) / panelWidth) * sessions.length),
            0,
            sessions.length - 1,
          );
          return formatDb(points[index].relativeDb);
        },
        extra: (pixelX) => {
          const index = clamp(
            Math.floor(((pixelX - plotLeft) / panelWidth) * sessions.length),
            0,
            sessions.length - 1,
          );
          const point = points[index];
          return [["实际功率", formatValue(point.value, "power")]];
        },
      });
    });

    setCoordinateConfig(container, { title: "0–1 kHz 扣除 25/50 Hz 邻域前后对照", regions });
    const goodCount = goodSessions.length;
    const badCount = sessions.length - goodCount;
    elements.lowPeakNotchCaption.textContent = `${sessions[0].caliber}：每会话取第一段完整 10 秒连续振动数据，切成 ${meta.windowsPerSession ?? 10} 个 ${meta.windowSeconds ?? 1} 秒 Hann 周期图，计算 0–1 kHz 总功率与扣除 ${removedText} 后的功率，再取窗口中位数。每个面板以该通道、该指标数值较高的 Good 会话为 0 dB；当前 Good ${goodCount} 次、Bad ${badCount} 次。`;
  }

  function renderWindowHeatmap() {
    const plot = window.VALVE_PLOTDATA;
    const sessions = orderedSessions();
    if (!plot?.windowGrids || !sessions.length) {
      elements.windowHeatmapChart.innerHTML = '<div class="chart-empty">没有窗口热图数据。</div>';
      return;
    }

    const groups = sessions.map((session) => {
      const matrix = plot.windowGrids[session.id] || {};
      return {
        session,
        ch1: matrix.ch1?.vibration || [],
        ch2: matrix.ch2?.vibration || [],
      };
    });
    const totalRows = groups.reduce((sum, group) => sum + Math.max(group.ch1.length, group.ch2.length), 0);
    const bandCount = Math.max(...groups.map((group) => group.ch1[0]?.length || group.ch2[0]?.length || 0));
    if (!totalRows || !bandCount) {
      elements.windowHeatmapChart.innerHTML = '<div class="chart-empty">没有窗口分带数据。</div>';
      return;
    }

    const width = Math.max(520, elements.windowHeatmapChart.clientWidth || 1000);
    const rowHeight = clamp(900 / totalRows, 2.2, 5);
    const height = 86 + totalRows * rowHeight + 56;
    const margin = { top: 46, right: 20, bottom: 54, left: 92 };
    const gap = 34;
    const panelWidth = (width - margin.left - margin.right - gap) / 2;
    const plotHeight = totalRows * rowHeight;
    const colorLimit = 15;
    const maxFrequency = 25.6;
    const svg = chartSvg(
      elements.windowHeatmapChart,
      width,
      height,
      "逐秒窗口双通道分带热图",
      "左右分别为 CH1 和 CH2，每行是一个 1 秒窗口。",
    );
    const rawByChannel = {
      ch1: groups.flatMap((group) => group.ch1),
      ch2: groups.flatMap((group) => group.ch2),
    };
    const rowMeta = [];
    groups.forEach((group) => {
      group.ch1.forEach((_, rowIndex) => {
        rowMeta.push({
          session: group.session,
          window: rowIndex + 1,
        });
      });
    });
    const coordinateRegions = [];

    ["ch1", "ch2"].forEach((channel, panelIndex) => {
      const panelLeft = margin.left + panelIndex * (panelWidth + gap);
      const baselines = [];
      for (let band = 0; band < bandCount; band += 1) {
        const goodValues = groups
          .filter((group) => group.session.state === "Good")
          .flatMap((group) => group[channel].map((row) => row[band]))
          .filter((value) => Number.isFinite(value) && value > 0);
        baselines.push(median(goodValues));
      }

      appendAxisText(svg, panelLeft + panelWidth / 2, 24, channel === "ch1" ? "CH1 / AIN1" : "CH2 / AIN2");
      let rowOffset = 0;
      groups.forEach((group) => {
        const rows = group[channel];
        const cellWidth = panelWidth / bandCount;
        rows.forEach((values, rowIndex) => {
          values.forEach((value, band) => {
            const baseline = baselines[band];
            const difference = baseline > 0 && value > 0 ? 10 * Math.log10(value / baseline) : 0;
            svg.append(
              svgElement("rect", {
                x: panelLeft + band * cellWidth,
                y: margin.top + (rowOffset + rowIndex) * rowHeight,
                width: Math.max(1, cellWidth + 0.3),
                height: Math.max(1, rowHeight),
                fill: heatColorScaled(difference, colorLimit),
              }),
            );
          });
        });
        svg.append(
          svgElement("line", {
            x1: panelLeft,
            y1: margin.top + rowOffset * rowHeight,
            x2: panelLeft + panelWidth,
            y2: margin.top + rowOffset * rowHeight,
            class: "axis-line",
          }),
        );
        if (panelIndex === 0) {
          appendAxisText(
            svg,
            margin.left - 10,
            margin.top + (rowOffset + rows.length / 2) * rowHeight + 4,
            `${group.session.short} · ${group.session.state}`,
            "end",
          );
        }
        rowOffset += rows.length;
      });

      const tickStep = 5;
      for (let frequency = 0; frequency <= maxFrequency; frequency += tickStep) {
        appendAxisText(
          svg,
          panelLeft + (frequency / maxFrequency) * panelWidth,
          height - 30,
          `${frequency}k`,
        );
      }
      coordinateRegions.push({
        title: channel === "ch1" ? "CH1 / AIN1 逐秒窗口" : "CH2 / AIN2 逐秒窗口",
        left: panelLeft,
        right: panelLeft + panelWidth,
        top: margin.top,
        bottom: margin.top + plotHeight,
        xLabel: "频率",
        yLabel: "窗口",
        x: (pixel) => {
          const band = clamp(Math.floor(((pixel - panelLeft) / panelWidth) * bandCount), 0, bandCount - 1);
          return band === 25 ? "25–25.6 kHz" : `${band}–${band + 1} kHz`;
        },
        y: (pixel) => {
          const rowIndex = clamp(Math.floor((pixel - margin.top) / rowHeight), 0, rowMeta.length - 1);
          const meta = rowMeta[rowIndex];
          return `${meta.session.short} · ${meta.session.state} · 第 ${meta.window} 个窗口`;
        },
        extra: (pixelX, pixelY) => {
          const band = clamp(Math.floor(((pixelX - panelLeft) / panelWidth) * bandCount), 0, bandCount - 1);
          const rowIndex = clamp(Math.floor((pixelY - margin.top) / rowHeight), 0, rawByChannel[channel].length - 1);
          const value = rawByChannel[channel][rowIndex]?.[band];
          const baseline = baselines[band];
          const difference = baseline > 0 && value > 0 ? 10 * Math.log10(value / baseline) : null;
          return [["相对 Good", formatDb(difference)]];
        },
      });
    });

    const scaleX = width - 150;
    for (let index = 0; index < 5; index += 1) {
      const value = -colorLimit + (index * colorLimit) / 2;
      svg.append(
        svgElement("rect", {
          x: scaleX + index * 18,
          y: 10,
          width: 18,
          height: 8,
          fill: heatColorScaled(value, colorLimit),
        }),
      );
    }
    appendAxisText(svg, scaleX - 4, 18, `−${colorLimit}`, "end");
    appendAxisText(svg, scaleX + 94, 18, `+${colorLimit} dB`, "start");
    appendAxisText(svg, width / 2, height - 7, "频率（kHz）");
    elements.windowHeatmapCaption.textContent = `每行是一个 1 秒窗口，窗口按会话分组。红色表示比同口径 Good 窗口中位数高，蓝色表示低；颜色截断为 ±${colorLimit} dB。`;
    setCoordinateConfig(elements.windowHeatmapChart, {
      title: "逐秒窗口热图",
      regions: coordinateRegions,
    });
  }

  function sessionColor(session, index) {
    const fixedColors = {
      G1: "#32d6ff",
      G2: "#58e08f",
      B1: "#ff5f57",
      B2: "#ffb020",
      B3: "#bd72ff",
      B4: "#ff68b2",
    };
    if (fixedColors[session.short]) return fixedColors[session.short];
    const fallback = {
      Good: ["#32d6ff", "#58e08f", "#4db6ff"],
      Bad: ["#ff5f57", "#ffb020", "#bd72ff", "#ff68b2"],
    };
    const colors = fallback[session.state];
    return colors[index % colors.length];
  }

  function renderNotice() {
    const flags = [
      ...new Set(
        selectedSessions().flatMap((session) =>
          session.flags.map((flag) => `${session.short}：${flag}`),
        ),
      ),
    ];
    elements.caliberNotice.textContent = flags.length ? flags.join("；") : "";
  }

  function renderTable() {
    const rows = [...DATA.sessions].sort(
      (a, b) =>
        CALIBER_ORDER.indexOf(a.caliberId) - CALIBER_ORDER.indexOf(b.caliberId) ||
        a.state.localeCompare(b.state) ||
        a.short.localeCompare(b.short),
    );
    elements.sessionTableBody.replaceChildren(
      ...rows.map((session) => {
        const tr = document.createElement("tr");
        const flags = session.flags.length
          ? session.flags.map((flag) => `<span class="flag-pill">${escapeHtml(flag)}</span>`).join("")
          : '<span class="flag-empty">无</span>';
        tr.innerHTML = `
          <td>${escapeHtml(session.caliber)}</td>
          <td><button class="table-link" type="button" data-session="${escapeHtml(session.id)}" data-caliber="${escapeHtml(session.caliberId)}">${escapeHtml(session.short)}</button></td>
          <td><span class="state-pill ${session.state.toLowerCase()}">${session.state}</span></td>
          <td>${session.files}</td>
          <td>${formatDuration(session.duration)}</td>
          <td>${session.windows}</td>
          <td>${formatGap(session.maxGap)}</td>
          <td>${flags}</td>
        `;
        return tr;
      }),
    );
  }

  function renderChunks() {
    const session = SESSION_BY_ID.get(state.sessionId);
    const chunkRows = session ? DATA.chunks[session.id] || [] : [];
    elements.chunkSummary.textContent = session
      ? `${session.caliber} · ${session.short} · ${chunkRows.length} 个数据块`
      : "未选择会话";
    elements.chunkTableBody.replaceChildren(
      ...chunkRows.map((chunk, index) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td>${index + 1}</td>
          <td>${escapeHtml(chunk.name)}</td>
          <td>${escapeHtml(chunk.start.replace("T", " "))}</td>
          <td>${formatDuration(chunk.duration)}</td>
          <td>${chunk.gapBefore === null ? "—" : formatGap(chunk.gapBefore)}</td>
          <td>${escapeHtml(chunk.kind)}</td>
        `;
        return tr;
      }),
    );
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function renderAll() {
    const rows = currentRows();
    const evidence = evidenceFor(rows);
    updateThresholdControl();
    updateDirectionControl();
    renderNotice();
    renderSummary(rows, evidence);
    renderPlainExplanation(rows, evidence);
    renderPairSelects();
    renderWaveform2s();
    renderPsd();
    renderSessionPowerHeatmap();
    renderLowPeakNotch();
    renderTsaRaw();
    renderTsaSession();
    renderTsaCross();
    renderWindowHeatmap();
    renderSessionChart(rows);
    renderSessionSelect();
    renderWindowChart(rows);
    renderSpectrum(rows);
    renderWindowScatter(rows);
    renderHeatmap(rows);
    renderMigration();
    renderWaveform();
    renderTable();
    renderChunks();
    syncCustomSelects();
  }

  function chooseFeature(featureId) {
    state.featureId = featureId;
    state.threshold = 0;
    updateDirectionFromData();
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function prepareExportSvg(targetId) {
    const container = document.getElementById(targetId);
    const source = container?.querySelector("svg");
    if (!source) return null;
    const panel = container.closest(".panel");
    const headingTitle = panel?.querySelector(".section-heading h2")?.textContent?.trim() || "";
    const headingNote = panel?.querySelector(".section-explain")?.textContent?.trim() || "";
    const clone = source.cloneNode(true);
    const viewBox = (clone.getAttribute("viewBox") || "0 0 900 400").split(/\s+/).map(Number);
    const width = viewBox[2] || 900;
    const height = viewBox[3] || 400;
    const lineLength = Math.max(58, Math.floor(width / 11));
    const noteLines = [];
    for (let index = 0; index < headingNote.length && noteLines.length < 3; index += lineLength) {
      noteLines.push(headingNote.slice(index, index + lineLength));
    }
    const headerHeight = headingTitle ? 50 + Math.max(1, noteLines.length) * 16 : 0;
    const content = document.createElementNS(SVG_NS, "g");
    if (headerHeight) content.setAttribute("transform", `translate(0, ${headerHeight})`);
    while (clone.firstChild) content.append(clone.firstChild);
    clone.append(content);
    const exportHeight = height + headerHeight;
    clone.setAttribute("width", String(width));
    clone.setAttribute("height", String(exportHeight));
    clone.setAttribute("viewBox", `0 0 ${width} ${exportHeight}`);
    clone.setAttribute("xmlns", SVG_NS);

    const colorMap = {
      "var(--good)": "#64c89b",
      "var(--bad)": "#ed8172",
      "var(--good-soft)": "rgba(100,200,155,0.20)",
      "var(--bad-soft)": "rgba(237,129,114,0.20)",
      "var(--accent)": "#6dd7bd",
      "var(--muted)": "#91a09f",
      "var(--muted-strong)": "#b9c6c4",
      "var(--text)": "#eef4f3",
    };
    const replaceVariables = (value) =>
      Object.entries(colorMap).reduce(
        (result, [token, color]) => result.replaceAll(token, color),
        value,
      );
    clone.querySelectorAll("*").forEach((node) => {
      for (const attribute of ["fill", "stroke"]) {
        const value = node.getAttribute(attribute);
        if (value?.includes("var(")) node.setAttribute(attribute, replaceVariables(value));
      }
    });

    const style = document.createElementNS(SVG_NS, "style");
    style.textContent = `
      text { fill: #b9c6c4; font-family: "Segoe UI", "Microsoft YaHei", sans-serif; font-size: 12px; }
      .axis-line { stroke: #3b4b53; stroke-width: 1; }
      .grid-line { stroke: #2a363d; stroke-width: 1; stroke-dasharray: 3 6; }
      .zero-line { stroke: #91a09f; stroke-width: 1.5; }
      .threshold-line { stroke: #e6b95d; stroke-width: 1.5; stroke-dasharray: 7 5; }
      .good-line { stroke: #64c89b; stroke-width: 2.5; fill: none; }
      .bad-line { stroke: #ed8172; stroke-width: 2.5; fill: none; }
      .good-mark { fill: #64c89b; }
      .bad-mark { fill: #ed8172; }
      .good-bar { fill: #64c89b; opacity: .86; }
      .bad-bar { fill: #ed8172; opacity: .86; }
      .selection-band { fill: rgba(109,215,189,.14); }
      .export-title { fill: #eef4f3; font-size: 16px; font-weight: 600; }
      .export-note { fill: #91a09f; font-size: 11.5px; }
    `;
    clone.insertBefore(style, clone.firstChild);
    const background = document.createElementNS(SVG_NS, "rect");
    background.setAttribute("x", "0");
    background.setAttribute("y", "0");
    background.setAttribute("width", String(width));
    background.setAttribute("height", String(exportHeight));
    background.setAttribute("fill", "#151d23");
    clone.insertBefore(background, style.nextSibling);
    if (headingTitle) {
      const titleNode = document.createElementNS(SVG_NS, "text");
      titleNode.setAttribute("x", "18");
      titleNode.setAttribute("y", "22");
      titleNode.setAttribute("class", "export-title");
      titleNode.textContent = headingTitle;
      clone.insertBefore(titleNode, content);
      const noteNode = document.createElementNS(SVG_NS, "text");
      noteNode.setAttribute("x", "18");
      noteNode.setAttribute("y", "43");
      noteNode.setAttribute("class", "export-note");
      noteLines.forEach((line, index) => {
        const tspan = document.createElementNS(SVG_NS, "tspan");
        tspan.setAttribute("x", "18");
        if (index) tspan.setAttribute("dy", "16");
        tspan.textContent = line;
        noteNode.append(tspan);
      });
      clone.insertBefore(noteNode, content);
      const divider = document.createElementNS(SVG_NS, "line");
      divider.setAttribute("x1", "18");
      divider.setAttribute("x2", String(width - 18));
      divider.setAttribute("y1", String(headerHeight - 8));
      divider.setAttribute("y2", String(headerHeight - 8));
      divider.setAttribute("stroke", "#2a363d");
      clone.insertBefore(divider, content);
    }
    return { clone, width, height: exportHeight };
  }

  function exportChart(targetId, format) {
    const prepared = prepareExportSvg(targetId);
    if (!prepared) return;
    const { clone, width, height } = prepared;
    const serializer = new XMLSerializer();
    const svgText = `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(clone)}`;
    const filename = `valve-${state.caliberId}-${targetId}.${format}`;

    if (format === "svg") {
      downloadBlob(new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }), filename);
      return;
    }

    const image = new Image();
    const url = URL.createObjectURL(new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }));
    image.onload = () => {
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = width * scale;
      canvas.height = height * scale;
      const context = canvas.getContext("2d");
      context.scale(scale, scale);
      context.fillStyle = "#151d23";
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (blob) downloadBlob(blob, filename);
      }, "image/png");
    };
    image.src = url;
  }

  function autoThreshold() {
    const rows = currentRows();
    const goodValues = rows
      .filter((row) => row.session.state === "Good")
      .map((row) => row.relativeDb)
      .filter(Number.isFinite);
    if (!goodValues.length) return;
    state.threshold = state.direction === "high" ? Math.max(...goodValues) : Math.min(...goodValues);
    state.threshold = Math.round(clamp(state.threshold, -40, 20) * 2) / 2;
    renderAll();
  }

  function exportCurrentRows() {
    const rows = currentRows();
    const headers = [
      "caliber",
      "session",
      "state",
      "channel",
      "feature",
      "metric",
      "value",
      "relative_db",
      "direction",
      "threshold_db",
      "predicted",
    ];
    const lines = [headers.join(",")];
    for (const row of rows) {
      const feature = FEATURE_BY_ID.get(state.featureId);
      lines.push(
        [
          row.session.caliber,
          row.session.short,
          row.session.state,
          state.channel.toUpperCase(),
          feature.label,
          state.metric === "power" ? "绝对功率" : "频带占比",
          row.value,
          row.relativeDb,
          state.direction === "high" ? "Bad偏高" : "Bad偏低",
          state.threshold,
          row.predictedBad ? "Bad" : "Good",
        ]
          .map((value) =>
            typeof value === "string" && value.includes(",")
              ? `"${value.replaceAll('"', '""')}"`
              : value,
          )
          .join(","),
      );
    }
    const blob = new Blob([`\ufeff${lines.join("\n")}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `valve-${state.caliberId}-${state.channel}-${state.featureId}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function bindEvents() {
    elements.caliberSelect.addEventListener("change", (event) => {
      state.caliberId = event.target.value;
      state.sessionId = null;
      resetPairSessions();
      state.threshold = 0;
      updateDirectionFromData();
      renderAll();
    });

    elements.channelSelect.addEventListener("change", (event) => {
      state.channel = event.target.value;
      state.threshold = 0;
      updateDirectionFromData();
      renderAll();
    });

    elements.featureSelect.addEventListener("change", (event) => {
      chooseFeature(event.target.value);
      renderAll();
    });

    elements.metricSelect.addEventListener("change", (event) => {
      state.metric = event.target.value;
      state.threshold = 0;
      updateDirectionFromData();
      renderAll();
    });

    elements.directionSelect.addEventListener("change", (event) => {
      state.direction = event.target.value;
      renderAll();
    });

    elements.thresholdRange.addEventListener("input", (event) => {
      state.threshold = Number(event.target.value);
      renderAll();
    });

    elements.autoThresholdButton.addEventListener("click", autoThreshold);
    elements.exportButton.addEventListener("click", exportCurrentRows);

    elements.resetButton.addEventListener("click", () => {
      Object.assign(state, defaults, { sessionId: null });
      resetPairSessions();
      populateControls();
      updateDirectionFromData();
      renderAll();
    });

    elements.sessionSelect.addEventListener("change", (event) => {
      state.sessionId = event.target.value;
      renderAll();
    });

    const pairSelectBindings = [
      {
        moduleKey: "waveform",
        select: elements.waveformGoodSelect,
        field: "goodId",
        render: renderWaveform2s,
      },
      {
        moduleKey: "waveform",
        select: elements.waveformBadSelect,
        field: "badId",
        render: renderWaveform2s,
      },
      {
        moduleKey: "psd",
        select: elements.psdGoodSelect,
        field: "goodId",
        render: renderPsd,
      },
      {
        moduleKey: "psd",
        select: elements.psdBadSelect,
        field: "badId",
        render: renderPsd,
      },
      {
        moduleKey: "tsa",
        select: elements.tsaGoodSelect,
        field: "goodId",
        render: renderTsaRaw,
      },
      {
        moduleKey: "tsa",
        select: elements.tsaBadSelect,
        field: "badId",
        render: renderTsaRaw,
      },
      {
        moduleKey: "sessionPower",
        select: elements.sessionPowerGoodSelect,
        field: "goodId",
        render: renderSessionPowerHeatmap,
      },
      {
        moduleKey: "sessionPower",
        select: elements.sessionPowerBadSelect,
        field: "badId",
        render: renderSessionPowerHeatmap,
      },
    ];
    pairSelectBindings.forEach((binding) => {
      binding.select.addEventListener("change", (event) => {
        state.pairs[binding.moduleKey][binding.field] = event.target.value || null;
        binding.render();
      });
    });
    elements.psdCompareModeSelect.addEventListener("change", (event) => {
      state.psdCompareMode = event.target.value;
      renderPsd();
    });
    elements.sessionPowerCompareModeSelect.addEventListener("change", (event) => {
      state.sessionPowerCompareMode = event.target.value;
      renderSessionPowerHeatmap();
    });

    document.querySelectorAll("[data-export-target]").forEach((button) => {
      button.addEventListener("click", () => {
        exportChart(button.dataset.exportTarget, button.dataset.exportFormat);
      });
    });

    elements.sessionTableBody.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-session]");
      if (!button) return;
      state.caliberId = button.dataset.caliber;
      state.sessionId = button.dataset.session;
      resetPairSessions();
      elements.caliberSelect.value = state.caliberId;
      state.threshold = 0;
      updateDirectionFromData();
      renderAll();
      elements.chunkSummary.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    let resizeTimer = null;
    window.addEventListener("resize", () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const rows = currentRows();
        renderSessionChart(rows);
        renderWindowChart(rows);
        renderSpectrum(rows);
        renderWaveform2s();
        renderPsd();
        renderSessionPowerHeatmap();
        renderLowPeakNotch();
        renderTsaRaw();
        renderTsaSession();
        renderTsaCross();
        renderWindowHeatmap();
        renderWindowScatter(rows);
        renderHeatmap(rows);
        renderMigration();
        renderWaveform();
      }, 120);
    });
  }

  function initialize() {
    elements.datasetStats.textContent = `${DATA.meta.files} 个 CSV · ${DATA.meta.sessions} 次采集 · ${DATA.meta.duration.toFixed(
      1,
    )} 秒 · ${DATA.meta.sizeGb.toFixed(1)} GB`;
    populateControls();
    updateDirectionFromData();
    bindEvents();
    enhanceAllSelects();
    document.querySelectorAll(".chart").forEach((chart) => installCoordinateTracker(chart));
    renderAll();
  }

  initialize();
})();
