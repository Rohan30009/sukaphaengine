// Shared by the Next step and Performance pages: reads the question map and saved progress, and builds the inputs the
// engine needs. Rules live in parishram-engine.js, question-picker.js, test-planner.js and progress-model.js.
window.ParishramPage = (function () {
  "use strict";
  const E = window.ParishramEngine, T = window.ParishramTests, HISTORY = "apsc_upsc_tracker_meta_v1", STATE = "sukapha_engine_v1", RUNNING = "sukapha_active_mock_v1";
  // One choice can cover several papers of the same exam.
  const EXAMS = [["APSC CCE", ["apsc-cce-prelims"]], ["APSC allied exams", ["apsc-allied"]], ["UPSC CSE", ["upsc-cse-prelims-gs1"]], ["CDS (GK and Maths)", ["upsc-cds-gk", "upsc-cds-maths"]],
    ["NDA (GAT and Maths)", ["upsc-nda-gat", "upsc-nda-maths"]], ["CAPF", ["upsc-capf"]], ["SBI PO", ["sbi-po-prelims"]]];
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props || {}); n.append(...kids.flat(9).filter(k => k !== null && k !== undefined && k !== false && k !== "")); return n; };
  const count = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");
  const now = () => new Date().toISOString(), today = () => E.dayOf(now());
  const day = d => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" });
  const btn = (text, onclick, main) => el("button", { type: "button", className: "btn" + (main ? " main" : ""), onclick }, text);
  const link = (text, href, main) => el("a", { className: "btn" + (main ? " main" : ""), href }, text);

  // ---------- saved progress ----------
  const read = key => { const raw = SukaphaStore.getItem(key); return raw ? SukaphaStore.parseBackup(raw) : null; };
  const readState = () => read(STATE) || E.emptyState();
  const saveState = s => SukaphaStore.setItem(STATE, JSON.stringify(s));
  const change = f => { const s = f(Object.assign({}, readState())); saveState(s); return s; };
  const prefs = () => Object.assign({ exam: 0, subject: "", minutes: 30, dates: {} }, readState().prefs);
  const setPrefs = p => change(s => Object.assign(s, { prefs: Object.assign(prefs(), p) }));
  let map;
  function readAttempts() {
    const list = E.fromTracker((read(HISTORY) || {}).attemptHistory);
    for (const test of ["apsc", "adre"]) list.push(...E.fromDiagnostic(test, read("sukapha_diag_last_attempt_v1_" + test) || (test === "adre" ? read("sukapha_diag_last_attempt_v1") : null), map.diagnostics));
    return list;
  }
  /** Save an answer exactly as practice does, so the bank, Revision and Performance all see it once. */
  function saveAnswer(id, picked, correct, source, seconds) {
    const t = read(HISTORY) || { version: 1, migratedPreQuiz: false, collections: {}, attemptHistory: {}, lastAttempted: {}, revisionHistory: {}, questionNotes: {}, quickNotes: "", quickNotesUpdatedAt: null };
    for (const k of ["collections", "attemptHistory", "lastAttempted"]) t[k] = t[k] || {};
    const row = { ts: now(), picked, correct, source }; if (seconds > 0) row.sec = seconds;
    (t.attemptHistory[id] = t.attemptHistory[id] || []).push(row); t.lastAttempted[id] = { ...row };
    if (!correct) (t.collections[id] = t.collections[id] || { revise: false, critical: false, wrong: false }).wrong = true;
    SukaphaStore.setItem(HISTORY, JSON.stringify(t));
  }

  // ---------- the question map ----------
  const files = new Map();
  const get = path => { if (!files.has(path)) files.set(path, SukaphaStore.fetchJSON(path + "?v=" + SukaphaDataLoader.DATA_VERSION).catch(e => { files.delete(path); throw e; })); return files.get(path); };
  async function load() {
    const [m, packs] = await Promise.all([get("content/engine/skill-map.json"), get("content/packs/index.json").then(x => Promise.all(x.packs.map(p => get("content/packs/" + p + "/pack.json"))))]);
    const asked = new Map();
    map = { ...m, packTitles: new Map(packs.map(p => [p.id, p.title])), questions: m.questions.map(r => {
      const subject = m.subjects[r[1]].id, examId = m.exams[r[4]], k = examId + "|" + subject; asked.set(k, (asked.get(k) || 0) + 1);
      return { id: r[0], subject, module: r[2], eligible: !!(r[3] & 1), scored: !!(r[3] & 1), verification: r[3] & 2 ? "official" : "other", official: !!(r[3] & 2), needsPicture: !!(r[3] & 4), assam: !!(r[3] & 8), examId, competency: r[5],
        survivor: r[6] || r[0], file: m.files[r[7]], options: r[8], difficulty: r[9], stimulus: r[10] || null, reserved: r[11] ? m.papers[r[11] - 1].id : null }; }) };
    map.byId = new Map(map.questions.map(q => [q.id, q]));
    map.asks = (subject, papers) => papers.reduce((n, p) => n + (asked.get(p + "|" + subject) || 0), 0) >= 5;       // a stray question or two does not make a subject
    map.topics = new Map(m.subjects.flatMap(s => s.topics.map(t => [t.id, { title: t.title, subject: s.name, subjectId: s.id }])));
    return map;
  }
  const papersOf = exam => EXAMS[exam][1], nameOf = exam => EXAMS[exam][0].replace(/ \(.*/, "");
  /** Subjects in the chosen exam, and the questions on them. A reserved paper is released once the learner has sat it. */
  function scope(exam, sat) {
    const examIds = papersOf(exam), subjects = map.subjects.filter(s => map.asks(s.id, examIds)), ids = new Set(subjects.map(s => s.id));
    return { examIds, subjects, topics: subjects.flatMap(s => s.topics.map(t => ({ id: t.id, title: t.title, pre: t.pre, note: !!t.note }))),
      questions: map.questions.filter(q => ids.has(q.subject)).map(q => (q.reserved && sat.has(q.reserved) ? { ...q, reserved: null } : q)) };
  }

  // ---------- tests taken in the app ----------
  const running = () => { const t = read(RUNNING); return t && t.version === 1 && Array.isArray(t.questionIds) && t.questionIds.length && t.answers && Number.isFinite(t.startedAt) ? t : null; };
  const finishedTests = state => T.finished({ state, history: read("apsc_mock_full_history_v1"), attempts: read("sukapha_exam_attempts_v1"), papers: map.papers });
  /** Match tests started from Next step with their results. Answers are already in the shared history, saved once by the app. */
  function settleTests() {
    const s = readState(); if (!s.tests) return s;
    const live = running(), open = read("sukapha_exam_active_v1") || {}, results = new Map(finishedTests(s).filter(t => t.kind !== "mixed").map(t => [t.own || t.startedAt, t])); let changed = false, predictions = [];
    const tests = { ...s.tests };
    for (const t of Object.values(tests)) {
      if (t.finishedAt || t.dropped || t.kind === "mixed") continue;
      const r = results.get(t.id) || results.get(t.startedAt);
      if (r) {
        const { expected, ...kept } = t; tests[t.id] = { ...kept, finishedAt: new Date(r.at).toISOString(), right: r.right, total: r.total }; changed = true;
        if (expected && r.answers) t.ids.forEach((id, i) => { const a = r.answers[i]; if (a && r.key2[i] && expected[i]) predictions.push({ q: id, at: tests[t.id].finishedAt, topic: map.byId.get(id).module, statistics: expected[i][0], bkt: expected[i][1], correct: a === r.key2[i] }); });
      } else if (t.pack ? !open[t.paperId] && Date.now() - t.startedAt > 864e5 : !live || live.startedAt !== t.startedAt) { const { expected, ...kept } = t; tests[t.id] = { ...kept, dropped: true }; changed = true; }   // deleted in the app
    }
    if (!changed) return s;
    const next = E.addPredictions({ ...s, tests }, predictions); saveState(next); return next;
  }
  /** Everything a page needs, read fresh. */
  function snapshot(exam) {
    const state = settleTests(), done = finishedTests(state), sat = new Set(done.map(t => t.paperId).filter(Boolean)), s = scope(exam, sat);
    return { ...s, state, done, sat, attempts: readAttempts(), asOf: now(), exam: nameOf(exam) };
  }
  const progress = snap => window.ParishramProgress.create({ engine: E, subjects: snap.subjects, questions: snap.questions, attempts: snap.attempts, asOf: snap.asOf, examIds: snap.examIds, state: snap.state,
    sectionals: snap.done.filter(t => t.kind === "sectional" && t.total).map(t => ({ subject: t.subject, share: t.right / t.total, at: t.at })) });

  const theMap = () => map;
  return Object.freeze({ EXAMS, RUNNING, el, count, now, today, day, btn, link, read, readState, saveState, change, prefs, setPrefs, saveAnswer, get, load, map: theMap, nameOf, running, snapshot, progress });
})();
