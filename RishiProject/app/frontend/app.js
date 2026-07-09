const state = {
  datasets: [],
  activeDataset: null,
  overview: null,
  stats: null,
  probabilities: null,
  similarity: null,
  groups: null,
  reports: null,
  activeStudent: null,
  activeGroupIndex: null,
};

const datasetSelect = document.getElementById("datasetSelect");
const messageArea = document.getElementById("messageArea");
const summaryCards = document.getElementById("summaryCards");
const subjectPulse = document.getElementById("subjectPulse");
const riskOverview = document.getElementById("riskOverview");
const momentumOverview = document.getElementById("momentumOverview");
const heroStudentsCount = document.getElementById("heroStudentsCount");
const heroClassAvg = document.getElementById("heroClassAvg");
const heroRiskCount = document.getElementById("heroRiskCount");
const studentsTable = document.getElementById("studentsTable");
const highlights = document.getElementById("highlights");
const statsTable = document.getElementById("statsTable");
const statsDetail = document.getElementById("statsDetail");
const probabilityContent = document.getElementById("probabilityContent");
const groupsContent = document.getElementById("groupsContent");
const buddyPairingsContent = document.getElementById("buddyPairingsContent");
const reportContent = document.getElementById("reportContent");
const themeToggle = document.getElementById("themeToggle");
const themeToggleLabel = document.getElementById("themeToggleLabel");
const themeToggleIcon = document.getElementById("themeToggleIcon");
const topbarBreadcrumb = document.getElementById("topbarBreadcrumb");
const pageTitle = document.getElementById("pageTitle");
const activeDatasetChip = document.getElementById("activeDatasetChip");
const studentModal = document.getElementById("studentModal");
const studentProfileContent = document.getElementById("studentProfileContent");
const groupDetailPanel = document.getElementById("groupDetailPanel");
const studentProfilePage = document.getElementById("studentProfilePage");
const studentProfilePageContent = document.getElementById("studentProfilePageContent");
const sidebar = document.getElementById("sidebar");
const sidebarOverlay = document.getElementById("sidebarOverlay");
const sidebarOpen = document.getElementById("sidebarOpen");
const sidebarClose = document.getElementById("sidebarClose");
const footerYear = document.getElementById("footerYear");

const SECTION_LABELS = {
  overview: { title: "Overview", breadcrumb: "Overview" },
  statistics: { title: "Statistics", breadcrumb: "Statistics" },
  probability: { title: "Probability", breadcrumb: "Probability" },
  groups: { title: "Study Groups", breadcrumb: "Study Groups" },
  reports: { title: "Reports", breadcrumb: "Reports" },
};

function setMessage(message, type = "success") {
  messageArea.innerHTML = `<div class="alert alert-${type} mb-0" role="alert">${message}</div>`;
}

function safeNumber(value, digits = 1) {
  const num = Number(value || 0);
  return Number.isFinite(num) ? num.toFixed(digits) : "0.0";
}

function openSidebar() {
  sidebar.classList.add("open");
  sidebarOverlay.classList.add("visible");
  sidebarOverlay.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}

function closeSidebar() {
  sidebar.classList.remove("open");
  sidebarOverlay.classList.remove("visible");
  sidebarOverlay.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

function applyTheme(theme) {
  document.body.dataset.theme = theme;
  window.localStorage.setItem("grade-matrix-theme", theme);
  const isDark = theme === "dark";
  if (themeToggleLabel) themeToggleLabel.textContent = isDark ? "Light" : "Dark";
  if (themeToggleIcon) {
    themeToggleIcon.className = isDark ? "bi bi-sun" : "bi bi-moon-stars";
  }
  if (themeToggle) themeToggle.setAttribute("aria-pressed", String(isDark));
}

function initTheme() {
  const savedTheme = window.localStorage.getItem("grade-matrix-theme");
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(savedTheme || (prefersDark ? "dark" : "light"));
}

function updateHeaderMeta(sectionId = "overview") {
  const meta = SECTION_LABELS[sectionId] || SECTION_LABELS.overview;
  if (pageTitle) pageTitle.textContent = meta.title;
  if (topbarBreadcrumb) topbarBreadcrumb.textContent = meta.breadcrumb;
  if (activeDatasetChip) {
    const selectedName = state.datasets.find((d) => d.id === state.activeDataset)?.name || "No dataset selected";
    activeDatasetChip.textContent = selectedName;
  }
}

function buildSubjectBars(scores) {
  const entries = Object.entries(scores || {});
  if (!entries.length) return "";
  const max = Math.max(...entries.map(([, v]) => Number(v) || 0), 1);
  return entries.map(([subject, value]) => {
    const pct = Math.round((Number(value) / max) * 100);
    return `
      <div class="mb-2">
        <div class="d-flex justify-content-between"><span>${subject}</span><span>${safeNumber(value, 1)}%</span></div>
        <div class="bar"><span style="width:${pct}%"></span></div>
      </div>
    `;
  }).join("");
}

function buildRadarPoints(scores) {
  const values = [scores?.Math, scores?.Science, scores?.English].map((v) => Number(v) || 0);
  return values.map((value, index) => {
    const angle = Math.PI / 2 + index * ((Math.PI * 2) / 3);
    const radius = 60 + (value / 100) * 48;
    const x = 110 + Math.cos(angle) * radius;
    const y = 110 + Math.sin(angle) * radius;
    return `${x},${y}`;
  }).join(" ");
}

function openStudentProfile(studentId) {
  if (!state.activeDataset || !studentId) return;
  state.activeStudent = studentId;
  studentModal.classList.add("open");
  studentModal.setAttribute("aria-hidden", "false");
  studentProfileContent.innerHTML = '<div class="text-muted">Loading profile…</div>';
  studentProfilePage.classList.remove("d-none");
  studentProfilePageContent.innerHTML = '<div class="text-muted">Loading profile…</div>';
  studentProfilePage.scrollIntoView({ behavior: "smooth", block: "start" });
  fetch(`/api/datasets/${state.activeDataset}/students/${studentId}`)
    .then((response) => response.json())
    .then((data) => {
      renderStudentProfile(data);
      renderStudentProfilePage(data);
    })
    .catch(() => {
      const err = '<div class="text-danger">Unable to load student profile.</div>';
      studentProfileContent.innerHTML = err;
      studentProfilePageContent.innerHTML = err;
    });
}

function closeStudentProfile() {
  studentModal.classList.remove("open");
  studentModal.setAttribute("aria-hidden", "true");
}

function renderStudentProfile(profile) {
  const { student, buddies, thresholds } = profile;
  const subjectCards = Object.entries(student.scores || {}).map(([subject, value]) => `
    <div class="subject-pill">
      <div class="label">${subject}</div>
      <div class="value">${safeNumber(value, 1)}%</div>
      <div class="text-muted small">Grade ${student.grades?.[subject] || "—"}</div>
    </div>
  `).join("");

  const buddyCards = Object.entries(buddies || {}).map(([mode, items]) => `
    <div class="mt-3">
      <h6 class="mb-2">${mode === "similar" ? "Similar partners" : "Complementary partners"}</h6>
      ${items.slice(0, 3).map((buddy) => `
        <div class="member-chip mb-2">
          <span>${buddy.name}</span>
          <span class="score-pill">${safeNumber(buddy.score, 2)}</span>
        </div>
      `).join("")}
    </div>
  `).join("");

  studentProfileContent.innerHTML = `
    <div class="profile-grid">
      <div class="profile-card">
        <div class="section-head">
          <h4 class="mb-0">${student.name}</h4>
          <span class="soft-pill">Rank #${student.rank}</span>
        </div>
        <p class="text-muted mb-3">Attendance ${safeNumber(student.attendance, 1)}% · Average ${safeNumber(student.average, 1)}%</p>
        <div class="subject-grid">${subjectCards}</div>
        <div class="mt-3">
          <div class="d-flex justify-content-between py-1"><strong>Passed all subjects</strong><span>${student.passed_all ? "Yes" : "No"}</span></div>
          <div class="d-flex justify-content-between py-1"><strong>Strongest</strong><span>${student.strongest_subject}</span></div>
          <div class="d-flex justify-content-between py-1"><strong>Weakest</strong><span>${student.weakest_subject}</span></div>
          <div class="d-flex justify-content-between py-1"><strong>Pass threshold</strong><span>${thresholds.pass}%</span></div>
          <div class="d-flex justify-content-between py-1"><strong>A threshold</strong><span>${thresholds.a}%</span></div>
        </div>
      </div>
      <div class="profile-card">
        <div class="section-head">
          <h5 class="mb-0">Score distribution</h5>
          <span class="soft-pill">By subject</span>
        </div>
        <svg viewBox="0 0 220 220" class="w-100 mb-3" style="height:200px;" aria-hidden="true">
          <circle cx="110" cy="110" r="62" fill="none" stroke="var(--border)" stroke-width="1"></circle>
          <circle cx="110" cy="110" r="42" fill="none" stroke="var(--border)" stroke-width="1"></circle>
          <line x1="110" y1="110" x2="110" y2="48" stroke="var(--border)"></line>
          <line x1="110" y1="110" x2="200" y2="150" stroke="var(--border)"></line>
          <line x1="110" y1="110" x2="20" y2="150" stroke="var(--border)"></line>
          <polygon points="${buildRadarPoints(student.scores)}" fill="rgba(29,78,216,0.15)" stroke="var(--blue)" stroke-width="2"></polygon>
        </svg>
        ${buddyCards || '<p class="text-muted mb-0">No partner suggestions available.</p>'}
      </div>
    </div>
  `;
}

function renderStudentProfilePage(profile) {
  const { student, buddies, thresholds } = profile;
  const subjectCards = Object.entries(student.scores || {}).map(([subject, value]) => `
    <div class="subject-pill">
      <div class="label">${subject}</div>
      <div class="value">${safeNumber(value, 1)}%</div>
      <div class="text-muted small">Grade ${student.grades?.[subject] || "—"}</div>
    </div>
  `).join("");

  const buddyCards = Object.entries(buddies || {}).map(([mode, items]) => `
    <div class="mt-3">
      <h6 class="mb-2">${mode === "similar" ? "Similar partners" : "Complementary partners"}</h6>
      ${items.slice(0, 3).map((buddy) => `
        <div class="member-chip mb-2">
          <span>${buddy.name}</span>
          <span class="score-pill">${safeNumber(buddy.score, 2)}</span>
        </div>
      `).join("")}
    </div>
  `).join("");

  const statusClass = student.passed_all ? "" : "warn";
  const statusLabel = student.passed_all ? "On track" : "Needs support";

  studentProfilePageContent.innerHTML = `
    <div class="student-profile-page__hero">
      <div>
        <p class="eyebrow accent">Student</p>
        <h3 class="mb-1">${student.name}</h3>
        <p class="text-muted mb-0">Rank #${student.rank} of ${student.class_size} · Attendance ${safeNumber(student.attendance, 1)}% · Average ${safeNumber(student.average, 1)}%</p>
      </div>
      <div class="score-pill">
        <span class="status-dot ${statusClass}"></span>
        ${statusLabel}
      </div>
    </div>
    <div class="profile-page-grid mt-3">
      <div class="profile-page-card">
        <div class="section-head">
          <h6 class="mb-0">Subject scores</h6>
          <span class="soft-pill">Grades</span>
        </div>
        <div class="subject-grid">${subjectCards}</div>
        <div class="mt-3">
          <div class="d-flex justify-content-between py-1"><strong>Pass threshold</strong><span>${thresholds.pass}%</span></div>
          <div class="d-flex justify-content-between py-1"><strong>A threshold</strong><span>${thresholds.a}%</span></div>
          <div class="d-flex justify-content-between py-1"><strong>Strongest</strong><span>${student.strongest_subject}</span></div>
          <div class="d-flex justify-content-between py-1"><strong>Weakest</strong><span>${student.weakest_subject}</span></div>
        </div>
      </div>
      <div class="profile-page-card">
        <div class="section-head">
          <h6 class="mb-0">Relative performance</h6>
          <span class="soft-pill">By subject</span>
        </div>
        ${buildSubjectBars(student.scores)}
        <div class="mt-3">
          <div class="d-flex justify-content-between"><strong>Class average</strong><span>${safeNumber(student.average, 1)}%</span></div>
          <div class="bar"><span style="width:${Math.min(100, Number(student.average || 0))}%"></span></div>
        </div>
      </div>
    </div>
    <div class="profile-page-grid mt-1">
      <div class="profile-page-card">
        <div class="section-head">
          <h6 class="mb-0">Suggested partners</h6>
          <span class="soft-pill">Cosine similarity</span>
        </div>
        ${buddyCards || '<p class="text-muted mb-0">No suggestions for this student.</p>'}
      </div>
      <div class="profile-page-card">
        <div class="section-head">
          <h6 class="mb-0">Pass status by subject</h6>
          <span class="soft-pill">Threshold ${thresholds.pass}%</span>
        </div>
        ${Object.entries(student.passed || {}).map(([subject, passed]) => `
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span>${subject}</span>
            <span class="score-pill">
              <span class="status-dot ${passed ? "" : "risk"}"></span>
              ${passed ? "Passed" : "Below threshold"}
            </span>
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

async function loadDatasets() {
  const res = await fetch("/api/datasets");
  state.datasets = await res.json();
  datasetSelect.innerHTML = "";
  if (!state.datasets.length) {
    datasetSelect.innerHTML = '<option value="">No datasets</option>';
    summaryCards.innerHTML = '<div class="metric-card"><div class="label">No data</div><div class="value">—</div><div class="text-muted">Generate or upload a dataset to begin.</div></div>';
    subjectPulse.innerHTML = '<p class="text-muted mb-0">No subject data yet.</p>';
    riskOverview.innerHTML = '<p class="text-muted mb-0">No students loaded.</p>';
    momentumOverview.innerHTML = '<p class="text-muted mb-0">—</p>';
    heroStudentsCount.textContent = "0";
    heroClassAvg.textContent = "0%";
    heroRiskCount.textContent = "0";
    studentsTable.innerHTML = '<tr><td colspan="4" class="text-muted">No students yet.</td></tr>';
    updateHeaderMeta();
    return;
  }
  state.datasets.forEach((dataset) => {
    const option = document.createElement("option");
    option.value = dataset.id;
    option.textContent = dataset.name;
    datasetSelect.appendChild(option);
  });
  if (!state.activeDataset || !state.datasets.some((item) => item.id === state.activeDataset)) {
    datasetSelect.value = state.datasets[0].id;
    await selectDataset(state.datasets[0].id);
  } else {
    datasetSelect.value = state.activeDataset;
    updateHeaderMeta();
  }
}

async function selectDataset(datasetId) {
  if (!datasetId) return;
  state.activeDataset = datasetId;
  const [overview, stats, probabilities, similarity, groups, reports] = await Promise.all([
    fetch(`/api/datasets/${datasetId}`).then((r) => r.json()),
    fetch(`/api/datasets/${datasetId}/stats`).then((r) => r.json()),
    fetch(`/api/datasets/${datasetId}/probabilities`).then((r) => r.json()),
    fetch(`/api/datasets/${datasetId}/similarity`).then((r) => r.json()),
    fetch(`/api/datasets/${datasetId}/groups`).then((r) => r.json()),
    fetch(`/api/datasets/${datasetId}/export`).then((r) => r.json()),
  ]);
  state.overview = overview;
  state.stats = stats;
  state.probabilities = probabilities;
  state.similarity = similarity;
  state.groups = groups;
  state.reports = reports;
  renderOverview();
  renderStats();
  renderProbability();
  renderGroups();
  renderStudyBuddies();
  renderReports();
  renderInsightPanels();
  updateHeaderMeta(document.querySelector(".nav-link.active")?.dataset.section || "overview");
}

function renderInsightPanels() {
  const subjectEntries = Object.entries(state.stats?.per_subject || {});
  const maxScore = Math.max(100, ...subjectEntries.map(([, values]) => Number(values.mean || 0)));
  const subjectBars = subjectEntries.map(([subject, values], index) => {
    const pct = Math.max(12, Math.min(100, (Number(values.mean || 0) / maxScore) * 100));
    const x = 25 + index * 86;
    return `
      <g>
        <rect x="${x}" y="${140 - pct}" width="58" height="${pct}" rx="6" fill="url(#barGradient)"></rect>
        <text x="${x + 29}" y="160" text-anchor="middle" fill="currentColor" font-size="11">${subject}</text>
        <text x="${x + 29}" y="${132 - pct}" text-anchor="middle" fill="currentColor" font-size="11">${safeNumber(values.mean, 1)}</text>
      </g>
    `;
  }).join("");

  const atRisk = (state.overview?.students || []).filter((s) => Number(s.average || 0) < 60);
  const riskRows = atRisk.slice(0, 5).map((student) => `
    <div class="d-flex justify-content-between align-items-center mb-2">
      <span>${student.name}</span>
      <span class="score-pill"><span class="status-dot risk"></span>${safeNumber(student.average, 1)}%</span>
    </div>
  `).join("") || '<p class="text-muted mb-0">All students are above the support threshold.</p>';

  momentumOverview.innerHTML = `
    <div class="d-flex justify-content-between mb-2"><span>Pass-all probability</span><strong>${Math.round(Number(state.probabilities?.pass_all_prob || 0) * 100)}%</strong></div>
    <div class="d-flex justify-content-between mb-2"><span>Study groups</span><strong>${state.groups?.groups?.length || 0}</strong></div>
    <div class="d-flex justify-content-between"><span>Class average</span><strong>${safeNumber(state.stats?.class_average, 1)}%</strong></div>
  `;

  subjectPulse.innerHTML = subjectEntries.length
    ? `<svg viewBox="0 0 320 170" class="w-100" style="height:170px;" role="img" aria-label="Subject performance chart"><defs><linearGradient id="barGradient" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="var(--blue)"></stop><stop offset="100%" stop-color="var(--mint)"></stop></linearGradient></defs><line x1="16" y1="140" x2="300" y2="140" stroke="var(--border)"></line>${subjectBars}</svg>`
    : '<p class="text-muted mb-0">No subject data yet.</p>';
  riskOverview.innerHTML = riskRows;
}

function renderOverview() {
  const { meta, students } = state.overview || { meta: {}, students: [] };
  const topStudent = students[0] || { name: "—", average: 0 };
  const attendanceAvg = students.reduce((sum, s) => sum + Number(s.Attendance || 0), 0) / Math.max(students.length, 1);
  const needsSupport = students.filter((s) => Number(s.average || 0) < 60);

  heroStudentsCount.textContent = meta.student_count || 0;
  heroClassAvg.textContent = `${safeNumber(state.stats?.class_average, 1)}%`;
  heroRiskCount.textContent = needsSupport.length;

  summaryCards.innerHTML = `
    <div class="metric-card"><div class="label">Dataset</div><div class="value">${meta.name || "—"}</div><div class="text-muted">${meta.student_count || 0} students</div></div>
    <div class="metric-card"><div class="label">Class average</div><div class="value">${safeNumber(state.stats?.class_average, 1)}%</div><div class="text-muted">All subjects</div></div>
    <div class="metric-card"><div class="label">Top performer</div><div class="value text-truncate">${topStudent.name || "—"}</div><div class="text-muted">${safeNumber(topStudent.average, 1)}% avg</div></div>
    <div class="metric-card"><div class="label">Attendance</div><div class="value">${safeNumber(attendanceAvg, 1)}%</div><div class="text-muted">${needsSupport.length} below 60%</div></div>
  `;

  studentsTable.innerHTML = students.slice(0, 12).map((student) => `
    <tr data-student-id="${student.id}">
      <td>${student.name}</td>
      <td>${safeNumber(student.average, 1)}%</td>
      <td>${safeNumber(student.Attendance, 1)}%</td>
      <td>${Number(student.average || 0) >= 70
    ? '<span class="badge text-bg-success">On track</span>'
    : Number(student.average || 0) >= 60
      ? '<span class="badge text-bg-warning">Watch</span>'
      : '<span class="badge text-bg-danger">Support</span>'}</td>
    </tr>
  `).join("") || '<tr><td colspan="4" class="text-muted">No students yet.</td></tr>';

  highlights.innerHTML = `
    <div class="mb-3">
      <div class="d-flex justify-content-between"><strong>Class average</strong><span>${safeNumber(state.stats?.class_average, 1)}%</span></div>
      <div class="bar"><span style="width:${Math.min(100, Number(state.stats?.class_average || 0))}%"></span></div>
    </div>
    <div class="mb-3">
      <div class="d-flex justify-content-between"><strong>Pass-all probability</strong><span>${Math.round(Number(state.probabilities?.pass_all_prob || 0) * 100)}%</span></div>
      <div class="bar"><span style="width:${Math.round(Number(state.probabilities?.pass_all_prob || 0) * 100)}%"></span></div>
    </div>
    <div>
      <strong>Students needing support</strong>
      <ul class="mt-2 mb-0 ps-3">
        ${needsSupport.length
    ? needsSupport.slice(0, 5).map((s) => `<li>${s.name} (${safeNumber(s.average, 1)}%)</li>`).join("")
    : "<li>None identified</li>"}
      </ul>
    </div>
  `;
}

function renderStats() {
  const rows = Object.entries(state.stats?.per_subject || {}).map(([subject, values]) => `
    <tr>
      <td>${subject}</td>
      <td>${safeNumber(values.mean, 1)}</td>
      <td>${safeNumber(values.median, 1)}</td>
      <td>${safeNumber(values.std, 1)}</td>
      <td>${safeNumber(values.min, 1)}</td>
      <td>${safeNumber(values.max, 1)}</td>
    </tr>
  `).join("");
  statsTable.innerHTML = `
    <div class="table-wrap">
      <table class="table table-striped">
        <thead><tr><th>Subject</th><th>Mean</th><th>Median</th><th>Std</th><th>Min</th><th>Max</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="6" class="text-muted">No data</td></tr>'}</tbody>
      </table>
    </div>
  `;
  const correlationRows = Object.entries(state.stats?.correlation || {}).map(([subject, values]) =>
    `<tr><td>${subject}</td>${Object.values(values).map((v) => `<td>${Number(v).toFixed(2)}</td>`).join("")}</tr>`
  ).join("");
  statsDetail.innerHTML = `
    <div class="buddy-card mb-3">
      <h6>Attendance vs overall performance</h6>
      <p class="mb-0">Correlation: <strong>${Number(state.stats?.attendance_overall_correlation || 0).toFixed(3)}</strong></p>
    </div>
    <div class="table-wrap">
      <table class="table table-striped">
        <thead><tr><th>Subject</th><th>Math</th><th>Science</th><th>English</th><th>Attendance</th></tr></thead>
        <tbody>${correlationRows || '<tr><td colspan="5" class="text-muted">No data</td></tr>'}</tbody>
      </table>
    </div>
  `;
}

function renderProbability() {
  const entries = Object.entries(state.probabilities?.per_subject || {}).map(([subject, values]) => `
    <div class="mb-3">
      <div class="d-flex justify-content-between"><strong>${subject}</strong><span>${Math.round(Number(values.pass_prob || 0) * 100)}% pass</span></div>
      <div class="bar"><span style="width:${Math.round(Number(values.pass_prob || 0) * 100)}%"></span></div>
      <small class="text-muted">A grade: ${Math.round(Number(values.a_prob || 0) * 100)}% · Above 80: ${Math.round(Number(values.above_80_prob || 0) * 100)}%</small>
    </div>
  `).join("");
  probabilityContent.innerHTML = `
    <div class="row g-3">
      <div class="col-md-7">
        <div class="buddy-card">
          <h6>Pass-all probability</h6>
          <div class="value fs-4 fw-bold">${Math.round(Number(state.probabilities?.pass_all_prob || 0) * 100)}%</div>
          <p class="text-muted mb-0">Based on ${state.probabilities?.total || 0} students</p>
        </div>
      </div>
      <div class="col-md-5">
        <div class="buddy-card">
          <h6>Grade thresholds</h6>
          <p class="mb-1">Pass: ${state.probabilities?.thresholds?.pass || 40}%</p>
          <p class="mb-0">A grade: ${state.probabilities?.thresholds?.a || 85}%</p>
        </div>
      </div>
    </div>
    <div class="mt-4">${entries || '<p class="text-muted">No probability data.</p>'}</div>
    ${(state.probabilities?.attendance_breakdown || []).length ? `
      <div class="mt-4">
        <h6>By attendance band</h6>
        ${state.probabilities.attendance_breakdown.map((item) =>
    `<div class="mb-2"><strong>${item.bucket}</strong> — ${item.count} students, ${Math.round(Number(item.pass_all_prob || 0) * 100)}% pass-all</div>`
  ).join("")}
      </div>` : ""}
  `;
}

function renderStudyBuddies() {
  const rows = (state.similarity?.students || []).slice(0, 10).map((student) => {
    const bestBuddy = student.buddies?.[0];
    if (!bestBuddy) return "";
    return `
      <div class="member-chip mb-2">
        <span>${student.name} + ${bestBuddy.name}</span>
        <span class="score-pill">${safeNumber(bestBuddy.cosine, 2)}</span>
      </div>
    `;
  }).join("");

  buddyPairingsContent.innerHTML = rows || '<p class="text-muted mb-0">No buddy pairings available.</p>';
}

function renderGroups() {
  const cards = (state.groups?.groups || []).map((group, index) => `
    <div class="buddy-card group-card mb-3${state.activeGroupIndex === index ? " selected" : ""}" data-group-index="${index}">
      <div class="d-flex justify-content-between align-items-center">
        <h6 class="mb-0">${group.group_id}</h6>
        <span class="soft-pill">Cohesion ${group.cohesion}</span>
      </div>
      <ul class="mt-2 mb-0 ps-3">
        ${group.members.map((m) => `<li>${m.name} — ${safeNumber(m.average, 1)}%</li>`).join("")}
      </ul>
    </div>
  `).join("") || '<p class="text-muted mb-0">No groups available. Load a dataset first.</p>';
  groupsContent.innerHTML = cards;
  renderGroupDetail();
}

function renderGroupDetail() {
  const group = state.groups?.groups?.[state.activeGroupIndex];
  if (!group) {
    groupDetailPanel.innerHTML = '<div class="empty-state">Select a group to view members and cohesion score.</div>';
    return;
  }
  const memberRows = group.members.map((member) => `
    <div class="member-chip">
      <span>${member.name}</span>
      <span class="score-pill">${safeNumber(member.average, 1)}%</span>
    </div>
  `).join("");
  const avgScore = group.members.reduce((s, m) => s + Number(m.average || 0), 0) / group.members.length;
  groupDetailPanel.innerHTML = `
    <div class="group-detail-panel">
      <div class="d-flex justify-content-between align-items-center">
        <h6 class="mb-0">${group.group_id}</h6>
        <span class="soft-pill">Cohesion ${group.cohesion}</span>
      </div>
      <div class="group-member-list">${memberRows}</div>
      <div class="profile-card">
        <div class="d-flex justify-content-between mb-2"><span>Group average</span><strong>${safeNumber(avgScore, 1)}%</strong></div>
        <div class="bar"><span style="width:${Math.min(100, avgScore)}%"></span></div>
        <p class="text-muted small mt-2 mb-0">${group.members.length} members grouped by subject similarity.</p>
      </div>
    </div>
  `;
}

function renderReports() {
  reportContent.innerHTML = `
    <div class="row g-3">
      <div class="col-md-6">
        <div class="buddy-card">
          <h6>Download report</h6>
          <p class="text-muted">Export the full analysis for the active dataset.</p>
          <div class="d-flex flex-wrap gap-2">
            <button class="btn btn-primary" onclick="downloadReport()"><i class="bi bi-filetype-json"></i> JSON</button>
            <button class="btn btn-outline-primary" onclick="downloadCsvReport()"><i class="bi bi-filetype-csv"></i> CSV</button>
          </div>
        </div>
      </div>
      <div class="col-md-6">
        <div class="buddy-card">
          <h6>Summary</h6>
          <p class="mb-1">Dataset: ${state.reports?.dataset?.name || "—"}</p>
          <p class="mb-1">Students: ${state.reports?.dataset?.student_count || 0}</p>
          <p class="mb-0">Pass-all probability: ${Math.round(Number(state.reports?.probabilities?.pass_all_prob || 0) * 100)}%</p>
        </div>
      </div>
    </div>
  `;
}

function downloadReport() {
  const blob = new Blob([JSON.stringify(state.reports, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${state.activeDataset || "report"}.json`;
  link.click();
}

function downloadCsvReport() {
  if (!state.activeDataset) return;
  const link = document.createElement("a");
  link.href = `/api/datasets/${state.activeDataset}/export/csv`;
  link.download = `${state.activeDataset || "report"}.csv`;
  link.click();
}

async function createDemoDataset(event) {
  event.preventDefault();
  const count = document.getElementById("demoCount").value;
  const name = document.getElementById("demoName").value;
  const formData = new FormData();
  formData.append("n_students", count);
  formData.append("name", name);
  const response = await fetch("/api/datasets/demo", { method: "POST", body: formData });
  const data = await response.json();
  setMessage(response.ok ? `Dataset "${data.name}" created.` : (data.detail || "Failed to create dataset."), response.ok ? "success" : "danger");
  await loadDatasets();
  if (response.ok) {
    datasetSelect.value = data.id;
    await selectDataset(data.id);
  }
}

async function uploadDataset(event) {
  event.preventDefault();
  const fileInput = document.getElementById("csvFile");
  if (!fileInput.files[0]) {
    setMessage("Select a CSV file first.", "warning");
    return;
  }
  const formData = new FormData();
  formData.append("file", fileInput.files[0]);
  formData.append("name", fileInput.files[0].name.replace(/\.csv$/i, ""));
  const response = await fetch("/api/datasets/upload", { method: "POST", body: formData });
  const data = await response.json();
  setMessage(response.ok ? `"${data.name}" uploaded.` : (data.detail || "Upload failed."), response.ok ? "success" : "danger");
  await loadDatasets();
  if (response.ok) {
    datasetSelect.value = data.id;
    await selectDataset(data.id);
  }
}

async function uploadClassDataset(event) {
  event.preventDefault();
  const fileInput = document.getElementById("classCsvFile");
  const nameInput = document.getElementById("classNameInput");
  if (!fileInput.files[0]) {
    setMessage("Select a class CSV file first.", "warning");
    return;
  }
  const formData = new FormData();
  formData.append("file", fileInput.files[0]);
  formData.append("name", (nameInput.value || fileInput.files[0].name.replace(/\.csv$/i, "")).trim());
  const response = await fetch("/api/datasets/upload", { method: "POST", body: formData });
  const data = await response.json();
  setMessage(response.ok ? `Class "${data.name}" uploaded.` : (data.detail || "Upload failed."), response.ok ? "success" : "danger");
  await loadDatasets();
  if (response.ok) {
    datasetSelect.value = data.id;
    await selectDataset(data.id);
  }
}

async function deleteActiveDataset() {
  if (!state.activeDataset) return;
  if (!window.confirm("Delete the selected dataset? This cannot be undone.")) return;
  const response = await fetch(`/api/datasets/${state.activeDataset}`, { method: "DELETE" });
  const data = await response.json();
  setMessage(data.ok ? "Dataset deleted." : "Delete failed.", data.ok ? "success" : "danger");
  state.activeDataset = null;
  await loadDatasets();
}

function activateSection(sectionId) {
  document.querySelectorAll(".content-section").forEach((s) => s.classList.add("d-none"));
  document.querySelectorAll(".nav-link").forEach((l) => l.classList.remove("active"));
  document.getElementById(sectionId).classList.remove("d-none");
  document.querySelector(`[data-section="${sectionId}"]`).classList.add("active");
  updateHeaderMeta(sectionId);
  closeSidebar();
}

document.querySelectorAll(".nav-link").forEach((link) => {
  link.addEventListener("click", () => activateSection(link.dataset.section));
});
document.getElementById("demoForm").addEventListener("submit", createDemoDataset);
document.getElementById("uploadForm").addEventListener("submit", uploadDataset);
document.getElementById("classUploadForm").addEventListener("submit", uploadClassDataset);
document.getElementById("refreshBtn").addEventListener("click", loadDatasets);
document.getElementById("deleteBtn").addEventListener("click", deleteActiveDataset);
datasetSelect.addEventListener("change", (e) => selectDataset(e.target.value));
studentsTable.addEventListener("click", (e) => {
  const row = e.target.closest("tr[data-student-id]");
  if (row) openStudentProfile(row.dataset.studentId);
});
groupsContent.addEventListener("click", (e) => {
  const card = e.target.closest(".group-card");
  if (card) {
    state.activeGroupIndex = Number(card.dataset.groupIndex);
    renderGroups();
  }
});
document.querySelectorAll("[data-close-modal]").forEach((el) => {
  el.addEventListener("click", closeStudentProfile);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeStudentProfile();
});
if (themeToggle) {
  themeToggle.addEventListener("click", () => applyTheme(document.body.dataset.theme === "dark" ? "light" : "dark"));
}
if (sidebarOpen) sidebarOpen.addEventListener("click", openSidebar);
if (sidebarClose) sidebarClose.addEventListener("click", closeSidebar);
if (sidebarOverlay) sidebarOverlay.addEventListener("click", closeSidebar);
window.addEventListener("resize", () => {
  if (window.innerWidth >= 992) closeSidebar();
});
if (footerYear) footerYear.textContent = String(new Date().getFullYear());

initTheme();
updateHeaderMeta();
loadDatasets();
