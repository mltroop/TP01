const fileInput = document.getElementById("fileInput");
const fileName = document.getElementById("fileName");
const loadSampleBtn = document.getElementById("loadSampleBtn");
const groupBySelect = document.getElementById("groupBySelect");
const measureSelect = document.getElementById("measureSelect");
const aggregationSelect = document.getElementById("aggregationSelect");
const chartTypeSelect = document.getElementById("chartTypeSelect");
const filterColumnSelect = document.getElementById("filterColumnSelect");
const filterValueSelect = document.getElementById("filterValueSelect");
const applyFilterBtn = document.getElementById("applyFilterBtn");
const clearFiltersBtn = document.getElementById("clearFiltersBtn");
const activeFilters = document.getElementById("activeFilters");
const kpiGrid = document.getElementById("kpiGrid");
const chartArea = document.getElementById("chartArea");
const chartSummary = document.getElementById("chartSummary");
const datasetSummary = document.getElementById("datasetSummary");
const resultsTable = document.getElementById("resultsTable");
const previewTable = document.getElementById("previewTable");

const sampleCsv = `Region,Segment,Month,Revenue,Profit,Orders
North,Enterprise,Jan,124000,28000,48
North,SMB,Jan,54000,11000,37
South,Enterprise,Jan,99000,21000,41
West,Consumer,Jan,68000,9000,56
East,Enterprise,Jan,87000,17000,33
North,Enterprise,Feb,132000,31000,51
North,SMB,Feb,62000,15000,40
South,Enterprise,Feb,108000,25000,43
West,Consumer,Feb,71000,12000,61
East,Enterprise,Feb,91000,19000,35
North,Enterprise,Mar,146000,36000,58
North,SMB,Mar,64000,14000,42
South,Enterprise,Mar,117000,27000,46
West,Consumer,Mar,76000,13000,64
East,Enterprise,Mar,98000,22000,39`;

const state = {
  rows: [],
  columns: [],
  numericColumns: [],
  categoricalColumns: [],
  filters: [],
};

const chartPalette = [
  "#0f766e",
  "#d97706",
  "#2563eb",
  "#dc2626",
  "#7c3aed",
  "#0891b2",
  "#65a30d",
  "#ea580c",
];

fileInput.addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) {
    return;
  }

  fileName.textContent = file.name;
  const text = await file.text();
  loadDataset(text);
});

loadSampleBtn.addEventListener("click", () => {
  fileName.textContent = "sample-business-data.csv";
  loadDataset(sampleCsv);
});

filterColumnSelect.addEventListener("change", refreshFilterValueOptions);
applyFilterBtn.addEventListener("click", applyFilter);
clearFiltersBtn.addEventListener("click", () => {
  state.filters = [];
  renderAll();
});
[groupBySelect, measureSelect, aggregationSelect, chartTypeSelect].forEach((element) =>
  element.addEventListener("change", renderAll)
);

function loadDataset(csvText) {
  const rows = parseCsv(csvText);
  if (!rows.length) {
    return;
  }

  const columns = Object.keys(rows[0]);
  const numericColumns = columns.filter((column) =>
    rows.every((row) => row[column] === "" || !Number.isNaN(Number(row[column])))
  );
  const categoricalColumns = columns.filter((column) => !numericColumns.includes(column));

  state.rows = rows.map((row) => normalizeRow(row, numericColumns));
  state.columns = columns;
  state.numericColumns = numericColumns;
  state.categoricalColumns = categoricalColumns.length ? categoricalColumns : columns;
  state.filters = [];

  setupControls();
  renderAll();
}

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) {
    return [];
  }

  const headers = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = splitCsvLine(line);
    return headers.reduce((row, header, index) => {
      row[header] = values[index] ?? "";
      return row;
    }, {});
  });
}

function splitCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"' && inQuotes && next === '"') {
      current += '"';
      index += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  result.push(current.trim());
  return result;
}

function normalizeRow(row, numericColumns) {
  const nextRow = { ...row };
  numericColumns.forEach((column) => {
    nextRow[column] = row[column] === "" ? null : Number(row[column]);
  });
  return nextRow;
}

function setupControls() {
  fillSelect(groupBySelect, state.categoricalColumns);
  fillSelect(measureSelect, state.numericColumns.length ? state.numericColumns : state.columns);
  fillSelect(filterColumnSelect, state.columns);

  if (!groupBySelect.value && state.categoricalColumns.length) {
    groupBySelect.value = state.categoricalColumns[0];
  }

  if (!measureSelect.value) {
    measureSelect.value = state.numericColumns[0] || state.columns[0];
  }

  refreshFilterValueOptions();
}

function fillSelect(selectElement, values) {
  selectElement.innerHTML = "";
  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    selectElement.append(option);
  });
}

function refreshFilterValueOptions() {
  const column = filterColumnSelect.value;
  const uniqueValues = [...new Set(state.rows.map((row) => String(row[column])))]
    .filter((value) => value !== "undefined")
    .sort((left, right) => left.localeCompare(right));

  fillSelect(filterValueSelect, uniqueValues);
}

function applyFilter() {
  const column = filterColumnSelect.value;
  const value = filterValueSelect.value;
  if (!column || value === "") {
    return;
  }

  const alreadyApplied = state.filters.some(
    (filter) => filter.column === column && String(filter.value) === value
  );

  if (!alreadyApplied) {
    state.filters.push({ column, value });
    renderAll();
  }
}

function renderAll() {
  const filteredRows = getFilteredRows();
  const grouped = buildGroupedData(filteredRows);

  renderFilters();
  renderKpis(filteredRows, grouped);
  renderChart(grouped);
  renderResultsTable(grouped);
  renderPreviewTable(filteredRows);
  renderSummaries(filteredRows, grouped);
}

function getFilteredRows() {
  return state.rows.filter((row) =>
    state.filters.every((filter) => String(row[filter.column]) === String(filter.value))
  );
}

function buildGroupedData(rows) {
  const groupBy = groupBySelect.value;
  const measure = measureSelect.value;
  const aggregation = aggregationSelect.value;
  const groupedMap = new Map();

  rows.forEach((row) => {
    const key = String(row[groupBy] ?? "Unknown");
    if (!groupedMap.has(key)) {
      groupedMap.set(key, []);
    }
    groupedMap.get(key).push(row);
  });

  return [...groupedMap.entries()]
    .map(([label, groupRows]) => ({
      label,
      value: aggregate(groupRows, measure, aggregation),
      count: groupRows.length,
    }))
    .sort((left, right) => right.value - left.value);
}

function aggregate(rows, measure, aggregation) {
  if (aggregation === "count") {
    return rows.length;
  }

  const values = rows
    .map((row) => row[measure])
    .filter((value) => typeof value === "number" && !Number.isNaN(value));

  if (!values.length) {
    return 0;
  }

  switch (aggregation) {
    case "avg":
      return values.reduce((sum, value) => sum + value, 0) / values.length;
    case "min":
      return Math.min(...values);
    case "max":
      return Math.max(...values);
    case "sum":
    default:
      return values.reduce((sum, value) => sum + value, 0);
  }
}

function renderFilters() {
  activeFilters.innerHTML = "";
  if (!state.filters.length) {
    activeFilters.textContent = "No filters applied";
    activeFilters.className = "filter-chip-row empty-state";
    return;
  }

  activeFilters.className = "filter-chip-row";
  state.filters.forEach((filter, index) => {
    const chip = document.createElement("div");
    chip.className = "filter-chip";
    chip.innerHTML = `<span>${filter.column}: ${filter.value}</span>`;

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.textContent = "x";
    removeButton.addEventListener("click", () => {
      state.filters.splice(index, 1);
      renderAll();
    });

    chip.append(removeButton);
    activeFilters.append(chip);
  });
}

function renderKpis(filteredRows, grouped) {
  const measure = measureSelect.value;
  const aggregation = aggregationSelect.value;
  const total = aggregate(filteredRows, measure, aggregation);
  const topGroup = grouped[0];
  const uniqueGroups = new Set(filteredRows.map((row) => row[groupBySelect.value])).size;

  const cards = [
    { label: "Rows in view", value: formatValue(filteredRows.length) },
    { label: `${capitalize(aggregation)} of ${measure}`, value: formatValue(total) },
    { label: `Distinct ${groupBySelect.value}`, value: formatValue(uniqueGroups) },
    {
      label: "Top segment",
      value: topGroup ? `${topGroup.label} (${formatValue(topGroup.value)})` : "No data",
    },
  ];

  kpiGrid.innerHTML = cards
    .map(
      (card) => `
        <article class="kpi-card">
          <p>${card.label}</p>
          <strong>${card.value}</strong>
        </article>
      `
    )
    .join("");
}

function renderChart(grouped) {
  if (!grouped.length) {
    chartArea.className = "chart-area empty-chart";
    chartArea.innerHTML = `<div class="empty-state">No data matches the current filter selection.</div>`;
    return;
  }

  chartArea.className = "chart-area";
  const limited = grouped.slice(0, 8);
  const chartType = chartTypeSelect.value;

  if (chartType === "line") {
    renderLineChart(limited);
    return;
  }

  if (chartType === "donut") {
    renderDonutChart(limited);
    return;
  }

  renderBarChart(limited);
}

function renderBarChart(data) {
  const maxValue = Math.max(...data.map((item) => item.value), 1);
  chartArea.innerHTML = `
    <div class="bar-wrap">
      <div class="bar-chart">
        ${data
          .map(
            (item) => `
              <div class="bar-group">
                <div class="bar-value">${formatValue(item.value)}</div>
                <div class="bar" style="height:${(item.value / maxValue) * 240 + 8}px"></div>
                <div class="axis-label">${item.label}</div>
              </div>
            `
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderLineChart(data) {
  const width = 700;
  const height = 320;
  const padding = 26;
  const maxValue = Math.max(...data.map((item) => item.value), 1);
  const step = data.length > 1 ? (width - padding * 2) / (data.length - 1) : 0;

  const points = data
    .map((item, index) => {
      const x = padding + index * step;
      const y = height - padding - (item.value / maxValue) * (height - padding * 2);
      return { ...item, x, y };
    });

  const linePath = points.map((point) => `${point.x},${point.y}`).join(" ");

  chartArea.innerHTML = `
    <div class="line-wrap">
      <svg class="line-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Line chart">
        <polyline
          fill="none"
          stroke="#0f766e"
          stroke-width="4"
          stroke-linecap="round"
          stroke-linejoin="round"
          points="${linePath}"
        ></polyline>
        ${points
          .map(
            (point) => `
              <circle cx="${point.x}" cy="${point.y}" r="6" fill="#d97706"></circle>
            `
          )
          .join("")}
      </svg>
      <div class="line-labels">
        ${data
          .map(
            (item) => `
              <div>
                <strong>${item.label}</strong><br />
                ${formatValue(item.value)}
              </div>
            `
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderDonutChart(data) {
  const total = data.reduce((sum, item) => sum + item.value, 0) || 1;
  let cursor = 0;
  const segments = data
    .map((item, index) => {
      const start = cursor;
      const slice = (item.value / total) * 360;
      cursor += slice;
      const color = chartPalette[index % chartPalette.length];
      return `${color} ${start}deg ${cursor}deg`;
    })
    .join(", ");

  chartArea.innerHTML = `
    <div class="donut-wrap">
      <div class="donut-shell">
        <div class="donut-ring" style="background: conic-gradient(${segments})"></div>
        <div class="donut-legend">
          ${data
            .map((item, index) => {
              const color = chartPalette[index % chartPalette.length];
              const share = ((item.value / total) * 100).toFixed(1);
              return `
                <div class="legend-row">
                  <span class="legend-swatch" style="background:${color}"></span>
                  <span>${item.label}</span>
                  <strong>${share}%</strong>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    </div>
  `;
}

function renderResultsTable(grouped) {
  const thead = resultsTable.querySelector("thead");
  const tbody = resultsTable.querySelector("tbody");
  thead.innerHTML = `
    <tr>
      <th>${groupBySelect.value || "Group"}</th>
      <th>${capitalize(aggregationSelect.value)} ${measureSelect.value || "Value"}</th>
      <th>Rows</th>
    </tr>
  `;

  tbody.innerHTML = grouped.length
    ? grouped
        .map(
          (item) => `
            <tr>
              <td>${item.label}</td>
              <td>${formatValue(item.value)}</td>
              <td>${item.count}</td>
            </tr>
          `
        )
        .join("")
    : `<tr><td colspan="3">No grouped results yet.</td></tr>`;
}

function renderPreviewTable(rows) {
  const previewRows = rows.slice(0, 8);
  const thead = previewTable.querySelector("thead");
  const tbody = previewTable.querySelector("tbody");

  if (!state.columns.length) {
    thead.innerHTML = "";
    tbody.innerHTML = "";
    return;
  }

  thead.innerHTML = `<tr>${state.columns.map((column) => `<th>${column}</th>`).join("")}</tr>`;
  tbody.innerHTML = previewRows
    .map(
      (row) => `
        <tr>
          ${state.columns.map((column) => `<td>${row[column] ?? ""}</td>`).join("")}
        </tr>
      `
    )
    .join("");
}

function renderSummaries(filteredRows, grouped) {
  datasetSummary.textContent = state.rows.length
    ? `${state.rows.length} rows loaded across ${state.columns.length} columns. Showing ${filteredRows.length} rows after filtering.`
    : "No dataset loaded.";

  if (!grouped.length) {
    chartSummary.textContent = "No chart available for the current selection.";
    return;
  }

  chartSummary.textContent = `${capitalize(chartTypeSelect.value)} chart of ${capitalize(
    aggregationSelect.value
  )} ${measureSelect.value} by ${groupBySelect.value}.`;
}

function formatValue(value) {
  if (typeof value !== "number") {
    return String(value);
  }

  if (Math.abs(value) >= 1000) {
    return new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 1,
      notation: "compact",
    }).format(value);
  }

  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(value);
}

function capitalize(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
}

loadDataset(sampleCsv);
