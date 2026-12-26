/* Sectional and full-length tests: what to build, when to suggest one, and what came of it.
 * Rules: parishram-engine-rules.pdf, section 7. No storage, network, clock or screen code.
 *
 * Measuring tests follow the exam. They are shared out by how often the exam asks each topic, never tilted towards weak ones.
 */
(function (root, factory) {
  "use strict";
  const api = factory(typeof module === "object" && module.exports ? require("./parishram-engine.js") : root.ParishramEngine, typeof module === "object" && module.exports ? require("./question-picker.js") : root.ParishramPicker);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ParishramTests = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (E, P) {
  "use strict";
  const DAY = 86400000;
  const CONFIG = Object.freeze({
    sectional: Object.freeze({ size: 25, sec: 1800 }), sectionalFrom: 0.5, fullFrom: 0.6, fullWithinDays: 60,
    // mode and marking are names the app's test runner knows. The marking rules are not verified against official notices.
    papers: Object.freeze({
      "apsc-cce-prelims": Object.freeze({ mode: "apsc_mode", marking: "apsc", right: 2, wrong: 0.5, full: Object.freeze({ name: "General Studies", size: 100, sec: 7200, assam: 33 }) }),
      "upsc-cse-prelims-gs1": Object.freeze({ mode: "upsc_mode", marking: "upsc", right: 2, wrong: 2 / 3, full: Object.freeze({ name: "General Studies Paper I", size: 100, sec: 7200 }) }),
      "upsc-cds-gk": Object.freeze({ mode: "cds_mode", marking: "cds", right: 100 / 120, wrong: 100 / 360, full: Object.freeze({ name: "General Knowledge", size: 120, sec: 7200 }) }),
      "upsc-cds-maths": Object.freeze({ mode: "cds_mode", marking: "cdsm", right: 1, wrong: 1 / 3, full: Object.freeze({ name: "Elementary Mathematics", size: 100, sec: 7200 }) }),
      // Original papers only, until more questions are added.
      "upsc-nda-maths": Object.freeze({ mode: "cds_mode", marking: "ndam", right: 2.5, wrong: 5 / 6, originalsOnly: true }),
      "sbi-po-prelims": Object.freeze({ originalsOnly: true, noSectional: true }),
      // The paper's size, time and marking are not confirmed, so there is no full test and sectionals count one mark a question.
      "upsc-capf": Object.freeze({ mode: "upsc_mode", marking: "raw", right: 1, wrong: 0 }),
      "upsc-nda-gat": Object.freeze({ mode: "upsc_mode", marking: "raw", right: 1, wrong: 0 }),
      "apsc-allied": Object.freeze({ mode: "upsc_mode", marking: "raw", right: 1, wrong: 0, originalsOnly: true }),
    }),
    // [days left at least, days between mixed sets, between sectionals, between full tests, focus]
    rhythm: Object.freeze([[91, 7, 7, 28, "Plans for weak topics"], [31, 7, 3.5, 14, "Weak topics and speed"], [8, null, 7, 7, "Pacing and review"], [-Infinity, null, null, null, "Due checks, refresh and flashcards"]]),
    scoreAfterFull: 2, scoreCover: 0.6,
  });
  const paperFor = (examIds, subject) => examIds.find(e => /maths$/.test(e) === (subject === "mathematics")) || examIds[0];

  /** Ask counts for the paper being tested, so a CDS maths test ignores CDS GK and the other way round. */
  function build({ kind, examId, subjects, questions, topics, seen, held, sat, seed, subject = null, chapter = null }) {
    const spec = CONFIG.papers[examId], asked = E.askedCounts(questions, new Set([examId])), facts = P.topicFacts(topics), maths = /maths$/.test(examId);
    const inPaper = subjects.filter(s => (kind === "full" ? (s.id === "mathematics") === maths : s.id === subject));
    const each = inPaper.map(s => ({ id: s.id, name: s.name, topics: s.topics.filter(t => (!chapter || (t.ch || t.id) === chapter) && asked.get(t.id) > 0) }));
    const weight = s => s.topics.reduce((n, t) => n + asked.get(t.id), 0), size = kind === "full" ? spec.full.size : CONFIG.sectional.size;
    const counts = P.shareOut(size, each.map(weight)), topicCounts = [];
    each.forEach((s, i) => P.shareOut(counts[i], s.topics.map(t => asked.get(t.id))).forEach((n, j) => { if (n) topicCounts.push([s.topics[j].id, n]); }));
    const allowed = new Map(each.flatMap(s => s.topics).map(t => [t.id, Object.assign({}, facts.get(t.id), { need: 0, due: false, p: null })]));   // never tilted to weak topics
    const quotas = kind === "full" ? each.map((s, i) => ({ name: s.name, field: "subject", value: s.id, count: counts[i] })).filter(q => q.count) : [];
    if (kind === "full" && spec.full.assam) quotas.push({ name: "Assam", field: "assam", value: true, count: spec.full.assam });
    const set = P.build({ questions: examId === "sbi-po-prelims" ? questions : questions.filter(q => q.options === 4), size, seed, exams: [examId], seen, held, reservedFrom: sat, topics: allowed, topicCounts, quotas });
    const sec = kind === "full" ? spec.full.sec : CONFIG.sectional.sec;
    return Object.assign({}, set, { sec: set.got < size ? Math.max(60, Math.round(sec * set.got / size / 60) * 60) : sec });     // a shorter offer gets a fair share of the time
  }
  /** The saved test the app's runner opens. The app shows, times and scores it, then saves every answer once. */
  const forRunner = (t, spec) => ({ version: 1, savedAt: t.startedAt, startedAt: t.startedAt, durationSec: t.sec, mode: spec.mode, marking: spec.marking, pool: "engine", paperId: t.paperId || null, title: t.title, questionIds: t.ids, answers: {}, marked: {}, currentIdx: 0 });

  /** Finished tests, newest first, from the engine's own list, the app's test history and its exam papers. Each test appears once. */
  function finished({ state, history, attempts, papers }) {
    const own = Object.values((state && state.tests) || {}), byStart = new Map(own.map(t => [t.startedAt, t])), info = new Map(papers.map(p => [p.id, p])), out = [];
    for (const h of Array.isArray(history) ? history : []) {
      const start = Number(String(h.id).replace("mock-", "")), t = byStart.get(start), paper = info.get(h.paperId), kind = t ? t.kind : paper || h.total >= 100 ? "full" : null;
      if (!kind) continue;
      out.push({ key: h.id, own: t ? t.id : null, at: h.timestamp, startedAt: start, kind, subject: t ? t.subject : null, title: t ? t.title : h.poolLabel, paperId: h.paperId || null, examId: t ? t.examId : paper ? paper.examId : null, right: h.correct, wrong: h.wrong, blank: h.skipped, total: h.total - (h.unscored || 0),
        score: h.scoreText, usedSec: h.timeUsedSec, ids: h.questionIds, answers: h.answers, key2: h.correctAnswers, results: "app/index.html#/results?id=" + h.id, reviewedAt: t ? t.reviewedAt || null : undefined });
    }
    for (const a of Array.isArray(attempts) ? attempts : []) {
      const paper = info.get(a.paperId); if (!paper || !a.summary) continue; const s = a.summary;
      const t = own.find(x => x.paperId === a.paperId && x.pack && a.startedAt >= x.startedAt && (!x.finishedAt || Date.parse(x.finishedAt) === a.submittedAt));   // started from Next step
      out.push({ key: a.id, own: t ? t.id : null, reviewedAt: t ? t.reviewedAt || null : undefined, at: a.submittedAt, startedAt: a.startedAt, kind: "full", subject: null, title: paper.title, paperId: a.paperId, examId: paper.examId, right: s.correct, wrong: s.incorrect, blank: s.unattempted, total: s.correct + s.incorrect + s.unattempted,
        score: Math.round(s.score * 100) / 100 + " / " + s.max, usedSec: Math.round((a.submittedAt - a.startedAt) / 1000), ids: a.questionIds, results: "app/index.html#/exam/" + paper.pack + "/" + paper.id + "?attempt=" + encodeURIComponent(a.id) + "&view=review&filter=incorrect" });
    }
    for (const t of own) if (t.kind === "mixed" && t.finishedAt) out.push({ key: t.id, at: Date.parse(t.finishedAt), startedAt: t.startedAt, kind: "mixed", subject: t.subject || null, title: t.title });
    return out.sort((a, b) => b.at - a.at || E.byText(String(a.key), String(b.key)));
  }
  const rhythmFor = daysLeft => { const r = CONFIG.rhythm.find(x => (daysLeft == null || daysLeft < 0 ? 1e9 : daysLeft) >= x[0]); return { mixed: r[1], sectional: r[2], full: r[3], focus: r[4] }; };

  /**
   * Which test to suggest, if any. The learner can start any test at any time: this only decides what is put forward.
   * coverage: [{ id, name, share, covered, level, chapters }] for the chosen exam. done: finished tests, newest first.
   */
  function suggest({ asOf, daysLeft, coverage, overallCovered, done, canFull, canSectional, canMixed }) {
    const beat = rhythmFor(daysLeft), now = Date.parse(asOf), since = kinds => { const t = done.find(x => kinds.includes(x.kind)); return t ? (now - t.at) / DAY : Infinity; };
    const isDue = (days, kinds) => days !== null && since(kinds) >= days - 0.5, near = daysLeft != null && daysLeft >= 0 && daysLeft <= CONFIG.fullWithinDays;
    if (canFull && isDue(beat.full, ["full"]) && (near || overallCovered >= CONFIG.fullFrom)) return { kind: "full", beat, reason: near ? "EXAM_NEAR" : "ENOUGH_JUDGED" };
    if (canSectional && isDue(beat.sectional, ["sectional", "chapter"])) {
      const last = id => { const t = done.find(x => x.subject === id && x.kind !== "mixed"); return t ? t.at : 0; };
      const ready = coverage.filter(s => !s.noTest && s.covered >= CONFIG.sectionalFrom).sort((a, b) => last(a.id) - last(b.id) || b.share - a.share || E.byText(a.id, b.id));
      for (const s of ready) {
        if (s.level !== "Novice") return { kind: "sectional", subject: s.id, beat, reason: "SUBJECT_READY" };
        const c = (s.chapters || []).filter(x => !x.single && x.asked && x.covered >= CONFIG.sectionalFrom)[0]; if (c) return { kind: "chapter", subject: s.id, chapter: c.id, chapterTitle: c.title, beat, reason: "NOVICE" };
        return { kind: "sectional", subject: s.id, beat, reason: "SUBJECT_READY" };
      }
    }
    if (canMixed && isDue(beat.mixed, ["mixed"])) return { kind: "mixed", beat, reason: "WEEKLY" };
    return { kind: null, beat, reason: "NOT_YET" };
  }

  /** An estimate of the marks in a full paper, with the range that luck alone gives. chances: [[how many questions, chance of right]]. */
  function expectedScore(chances, right, wrong) {
    let marks = 0, spread = 0, n = 0;
    for (const [k, q] of chances) { marks += k * (q * right - (1 - q) * wrong); spread += k * q * (1 - q) * (right + wrong) ** 2; n += k; }
    const w = 1.645 * Math.sqrt(spread); return { marks, max: n * right, low: marks - w, high: marks + w };
  }
  const mayShowScore = (fullTests, covered) => fullTests >= CONFIG.scoreAfterFull && covered >= CONFIG.scoreCover;

  return Object.freeze({ CONFIG, paperFor, build, forRunner, finished, rhythmFor, suggest, expectedScore, mayShowScore });
});
