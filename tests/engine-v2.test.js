// Rules PDF, sections 4 to 9. Run from the site folder: node --test tests/*.test.js
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const E = require("../js/parishram-engine.js"), P = require("../js/question-picker.js"), T = require("../js/test-planner.js"), M = require("../js/progress-model.js");
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, a + " is not " + b), day = (d, h = 6) => new Date(Date.UTC(2026, 0, d, h)).toISOString();
const rng = s => () => (s = s * 16807 % 2147483647) / 2147483647;
const rowsOf = (s, more = {}) => [...s].map((c, i) => ({ at: day(1 + i), correct: c === "R", source: "prelims", options: 4, ...more }));
const judge = (s, more, asOf = day(s.length + 1)) => E.judge(rowsOf(s, more), [], asOf, new Set(["apsc-cce-prelims"]));
const map = JSON.parse(fs.readFileSync(path.join(__dirname, "../content/engine/skill-map.json")));
const real = map.questions.map(r => ({ id: r[0], subject: map.subjects[r[1]].id, module: r[2], eligible: !!(r[3] & 1), scored: !!(r[3] & 1), verification: r[3] & 2 ? "official" : "other", needsPicture: !!(r[3] & 4), assam: !!(r[3] & 8), examId: map.exams[r[4]],
  survivor: r[6] || r[0], options: r[8], difficulty: r[9], stimulus: r[10] || null, reserved: r[11] ? map.papers[r[11] - 1].id : null }));
const byId = new Map(real.map(q => [q.id, q]));
const examScope = exams => { const subjects = map.subjects.filter(s => real.filter(q => q.subject === s.id && exams.includes(q.examId)).length >= 5), ids = new Set(subjects.map(s => s.id));
  return { examIds: exams, subjects, topics: subjects.flatMap(s => s.topics.map(t => ({ ...t, note: !!t.note }))), questions: real.filter(q => ids.has(q.subject)) }; };
/** A made-up learner: answers spread over many days. */
const learner = (qs, seed, share, right, from = Date.UTC(2026, 2, 1), step = 4e6) => { const r = rng(seed); return qs.filter(q => q.eligible && r() < share).map((q, i) => ({ questionId: q.id, at: new Date(from + i * step).toISOString(), correct: r() < right, source: r() < .3 ? "mock" : "prelims", seconds: r() < .5 ? 20 + r() * 120 : null })); };

// ---------- section 4 and the examples in section 9 ----------
test("Section 9: all six examples", () => {
  for (const [s, src, p, b, w, sec, l, rule] of [["WWR", "prelims", .400, .415, .75, 0, 0, 2], ["WRR", "prelims", .600, .825, .25, 0, .90, 7], ["WRRWRR", "prelims", .625, .931, .19, .10, 1, 7],
    ["RRRRWWWW", "prelims", .500, .205, .50, 0, 0, 2], ["WWWWRRRR", "prelims", .500, .977, .50, 0, 1, 3], ["RRRRRRRRRR", "mock", .917, 1, 0, 1, 1, 6]]) {
    const j = judge(s, { source: src }); near(j.p, p, 5e-4); near(j.bkt, b, 5e-4); near(j.weak, w, .006); near(j.secure, sec, .006); near(j.learnt, l, .006); assert.equal(j.rule, rule, s);
  }
  near(judge("WRRWRR").bkt, 0.930952832);
});
test("Guess is 1 / options, and mocks, papers, Diagnostics and checks teach nothing", () => {
  near(E.bktStep(.5, true, false, E.CONFIG.bkt, 5).predicted, .5 * .9 + .5 * .2); near(E.bktStep(.5, true, false, E.CONFIG.bkt, 4).predicted, .575);
  for (const source of ["mock", "original_paper", "exam_pack", "diagnostic_exam", "engine_check", "engine_placement"]) near(judge("W", { source }).bkt, .117647059);
  for (const source of ["prelims", "engine_practice", "engine_timed", "engine_mixed"]) near(judge("W", { source }).bkt, .205882353);
});
test("When the methods disagree, the next 5 answers settle it once", () => {
  const s = "WWWWRRRR"; assert.equal(judge(s).rule, 3); const at = judge(s).settle; assert.equal(at.answered + at.left, 5);
  let seen = new Set();
  for (let m = 0; m < 2 ** 9; m++) { const x = s.slice(0, 5) + [...Array(9)].map((_, i) => (m >> i & 1 ? "R" : "W")).join(""), j = judge(x); if (!j.settle) continue; assert.equal(j.rule === 3, j.settle.left > 0, x); if (j.settle.left) continue;
    assert.equal(j.rule, j.settle.correct <= 2 ? 2 : 7, x); seen.add(j.settle.correct); }
  assert.ok(seen.size >= 3);
});
test("Speed advice needs 3 correct timed answers, and shared passages never count", () => {
  const all = "RRRRRRRRRR", slow = { seconds: 150, examId: "apsc-cce-prelims" }; assert.equal(judge(all, slow).rule, 4); near(judge(all, slow).slow, 1); assert.equal(judge(all, { ...slow, seconds: 72 }).rule, 6);
  const some = rowsOf(all).map((r, i) => (i < 2 ? { ...r, ...slow } : r)); const j = E.judge(some, [], day(11), new Set(["apsc-cce-prelims"])); assert.equal(j.slow, null); assert.equal(j.rule, 6);
  const q = { id: "a", module: "T", eligible: true, scored: true, stimulus: 4 }; assert.equal(E.evidence({ questions: [q], attempts: [{ questionId: "a", at: day(1), correct: true, seconds: 90 }], asOf: day(2) }).used[0].seconds, null);
  const old = E.fromTracker({ a: [{ ts: day(1), picked: "A", correct: true, source: "prelims" }], b: [{ ts: day(1), picked: "A", correct: true, source: "prelims", sec: 41 }] }); assert.deepEqual(old.map(x => x.seconds), [null, 41]);
  assert.equal(E.secondsAllowed("upsc-cds-gk", "polity", new Set(["upsc-cds-gk"])), null); assert.equal(E.secondsAllowed("sbi-po-prelims", "english", new Set()), 30);
});
test("Refresh starts at 30 days, move on needs 10 answers", () => {
  assert.equal(judge("RRRRRRRRRR", {}, day(10 + 29)).rule, 6); assert.equal(judge("RRRRRRRRRR", {}, day(10 + 30, 7)).rule, 5); assert.equal(judge("RRRRRRRR").rule, 7);
});
test("The 90% range matches known Beta values", () => { const [a, b] = E.range(2, 2); near(a, .05 ** (1 / 3), 1e-6); near(b, .95 ** (1 / 3), 1e-6); });
test("Never suggest a topic the exam has not asked, and offer a probe of an unjudged earlier topic first", () => {
  const q = (id, module, examId = "x") => ({ id, module, eligible: true, scored: true, examId, options: 4 }), list = (m, n, e) => Array.from({ length: n }, (_, i) => q(m + i, m, e));
  const questions = [...list("A", 20), ...list("B", 20), ...list("C", 20, "other")], topics = [{ id: "A", title: "A" }, { id: "B", title: "B", pre: ["A"] }, { id: "C", title: "C" }];
  const attempts = ["B", "C"].flatMap(m => [0, 1, 2, 3].map(i => ({ questionId: m + i, at: day(1 + i), correct: false, source: "prelims" })));
  const r = E.recommend({ questions, topics, attempts, asOf: day(6), examIds: ["x"] }); assert.deepEqual(r.actions.map(a => a.type + a.topicId), ["tryA", "reviseB"]); assert.equal(r.actions[0].reasonCode, "PROBE_EARLIER_TOPIC");
});

// ---------- section 5 ----------
const task = (type, topicId, value, minutes, more = {}) => ({ type, topicId, value, minutes, priority: value, ...more });
test("The 30-minute example picks the group worth 152", () => {
  const p = E.dailyPlan({ actions: [task("due_check", "c", null, 6), task("revise", "a", 72, 12), task("revise", "b", 60, 12), task("try", "d", 40, 6, { unjudged: true })] }, { minutes: 30, cardsDue: 9 });
  near(p.value, 152); assert.equal(p.minutes, 30); assert.deepEqual(p.tasks.map(t => t.type), ["due_check", "revise", "try", "flashcards"]);
});
test("The day planner is exact: it matches trying every group, and keeps one task in five for unjudged topics", () => {
  const r = rng(5);
  for (let k = 0; k < 150; k++) {
    const n = 4 + Math.floor(r() * 9), actions = Array.from({ length: n }, (_, i) => r() < .4 ? task("revise", "p" + i, Math.round(r() * 100), 12) : r() < .5 ? task("try", "u" + i, Math.round(r() * 50), 6, { unjudged: true }) : task("recheck", "o" + i, Math.round(r() * 40), 6));
    const minutes = [15, 30, 45, 60][k % 4]; let best = 0;
    for (let m = 0; m < 2 ** n; m++) { let v = 0, t = 0, c = 0, u = 0; for (let i = 0; i < n; i++) if (m >> i & 1) { v += actions[i].value; t += actions[i].minutes; c++; if (actions[i].unjudged) u++; } if (t <= minutes && (!actions.some(a => a.unjudged && a.value > 0) || u >= Math.floor(c / 5))) best = Math.max(best, v); }
    const p = E.dailyPlan({ actions }, { minutes }); near(p.tasks.reduce((s, t) => s + t.value, 0), best); assert.ok(p.minutes <= minutes); assert.deepEqual(E.dailyPlan({ actions: [...actions].reverse() }, { minutes }).tasks.map(t => t.topicId).sort(), p.tasks.map(t => t.topicId).sort());
  }
});
test("Checks, started plans and a booked test come first, whole or not at all", () => {
  const p = E.dailyPlan({ actions: [task("continue", "a", null, 6), task("revise", "b", 90, 12)] }, { minutes: 30, booked: { minutes: 120 } });
  assert.deepEqual(p.tasks.map(t => t.type), ["continue", "revise"]); assert.equal(p.noRoom[0].type, "test"); assert.deepEqual(E.dailyPlan({ actions: [] }, { minutes: 4, cardsDue: 3 }).tasks, []);
});

// ---------- sections 1 and 6 ----------
test("NDA maths never reaches a learner of another exam: practice, checks, mixed sets or tests", () => {
  for (const exams of [["upsc-cds-gk", "upsc-cds-maths"], ["sbi-po-prelims"]]) {
    const s = examScope(exams), attempts = learner(s.questions.filter(q => q.subject === "mathematics" && q.examId !== "upsc-nda-maths" && !q.reserved), 3, .3, .3), input = { ...s, attempts, asOf: "2026-12-26T06:00:00Z" }, r = E.recommend(input);
    for (const t of s.topics.filter(t => real.some(q => q.module === t.id && q.examId === "upsc-nda-maths"))) {
      assert.ok(E.pickQuestions(s.questions, t.id, exams, new Set(), 500, "a").every(id => byId.get(id).examId !== "upsc-nda-maths"));
      const plan = E.startPlan({ ...input, topicId: t.id }).plan; assert.ok([...plan.practice, ...plan.checks.flatMap(c => c.ids)].every(id => byId.get(id).examId !== "upsc-nda-maths"));
    }
    const set = P.build({ questions: s.questions, size: 25, seed: "n", exams, topics: P.topicFacts(r.topics), roles: P.mixed(r.topics) }); assert.ok(set.ok); assert.ok(set.ids.every(id => byId.get(id).examId !== "upsc-nda-maths"));
  }
  const nda = examScope(["upsc-nda-gat", "upsc-nda-maths"]), any = nda.topics.flatMap(t => E.pickQuestions(nda.questions, t.id, nda.examIds, new Set(), 500, "a")); assert.ok(any.some(id => byId.get(id).examId === "upsc-nda-maths")); assert.ok(any.some(id => byId.get(id).examId === "upsc-cds-maths"));
});
test("Every usable question has its number of options, and reserved papers are never picked until sat", () => {
  assert.ok(real.filter(q => q.eligible).every(q => q.options >= 2)); assert.equal(map.papers.filter(p => p.reserved).length, 8);
  const s = examScope(["apsc-cce-prelims"]); for (const t of s.topics) assert.ok(E.pickQuestions(s.questions, t.id, s.examIds, new Set(), 999, "a").every(id => !byId.get(id).reserved));
});
test("A shared passage is given whole or not at all", () => {
  const s = examScope(["sbi-po-prelims"]); let whole = 0;
  for (const t of s.topics) for (const n of [3, 5]) { const ids = new Set(E.pickQuestions(s.questions, t.id, s.examIds, new Set(), n, "p" + n)); for (const id of ids) { const g = byId.get(id).stimulus; if (g) { whole++; assert.ok(real.filter(q => q.stimulus === g && q.eligible && !q.needsPicture).every(q => ids.has(q.id)), id); } } }
  assert.ok(whole > 0);
});
const request = (exams, seed, more = {}) => { const s = examScope(exams), attempts = learner(s.questions.filter(q => !q.reserved), 9, .2, .55), r = E.recommend({ ...s, attempts, asOf: "2026-12-26T06:00:00Z" }); return { r, req: { questions: s.questions, size: 25, seed, exams, seen: new Set(r.seen), held: new Set(), topics: P.topicFacts(r.topics.filter(t => t.askedInExam)), roles: P.mixed(r.topics), ...more } }; };
test("The same seed gives the same set in any input order; another seed may differ; every hard rule is checked separately", () => {
  for (const exams of [["apsc-cce-prelims"], ["upsc-cds-gk", "upsc-cds-maths"], ["sbi-po-prelims"]]) {
    const { req } = request(exams, "one"), a = P.build(req), b = P.build({ ...req, questions: [...req.questions].reverse() }); assert.deepEqual(a.ids, b.ids); assert.deepEqual(a.problems, []); assert.equal(a.got, 25); assert.ok(Object.isFrozen(a.ids)); assert.deepEqual(P.verify(req, a), []);
  }
});
test("The separate check catches each broken rule", () => {
  const { req } = request(["upsc-cds-gk", "upsc-cds-maths"], "x"), good = P.build(req), swap = id => ({ ...good, ids: [id, ...good.ids.slice(1)] }), find = f => req.questions.find(f).id, says = (set, word, more = {}) => assert.ok(P.verify({ ...req, ...more }, set).some(p => p.includes(word)), word);
  says(swap(find(q => !q.eligible)), "no reliable key"); says(swap(find(q => q.examId === "upsc-nda-maths" && q.eligible)), "NDA maths"); says(swap(find(q => q.reserved && q.eligible)), "reserved"); says(swap(good.ids[1]), "repeats"); says(swap(find(q => q.stimulus && q.eligible)), "split");
  says(good, "held", { held: new Set([good.ids[3]]) }); says(good, "seen", { seen: new Set([good.ids[3]]) }); says({ ...good, ids: good.ids.slice(1), got: 24 }, "shortage"); says(good, "time", { seconds: 60, secondsEach: () => 72 });
});
test("A shortage is reported and nothing is repeated", () => {
  const { req } = request(["apsc-cce-prelims"], "s"), few = req.questions.filter(q => q.eligible && !q.reserved && !req.seen.has(q.id) && q.survivor === q.id && req.topics.has(q.module)).slice(0, 6), set = P.build({ ...req, questions: few });
  assert.equal(set.got, 6); assert.equal(set.full, false); assert.ok(set.ok); assert.match(set.notes[0], /Only 6 of the 25/); assert.equal(P.build({ ...req, questions: [] }).got, 0);
});
test("Set mixes: the PRD's 25, other sizes, and the level blend at strength 66", () => {
  assert.deepEqual(P.roleCounts(25).map(x => x[1]), [10, 4, 4, 3, 2, 2]); assert.equal(P.roleCounts(10).reduce((n, x) => n + x[1], 0), 10); assert.deepEqual(P.levelCounts(M.shares(66)), [9, 12, 4]);
  const { r, req } = request(["apsc-cce-prelims"], "m"), set = P.build(req), weak = new Set(r.topics.filter(t => t.rule === 2).map(t => t.id)); assert.ok(set.ids.filter(id => weak.has(byId.get(id).module)).length >= 10);
});

// ---------- section 7 ----------
const full = (examId, seed, seen = new Set()) => { const s = examScope([examId]), r = E.recommend({ ...s, attempts: [], asOf: day(1) }); return { s, set: T.build({ kind: "full", examId, subjects: s.subjects, questions: s.questions, topics: r.topics, seen, held: new Set(), sat: new Set(), seed }) }; };
test("Full tests follow the subject shares in the rules PDF, with 33 Assam questions for APSC", () => {
  const order = ["history", "polity", "geography", "economy", "current", "science", "environment", "aptitude"];
  for (const [id, want, assam] of [["apsc-cce-prelims", [29, 16, 14, 14, 11, 6, 5, 5], 33], ["upsc-cse-prelims-gs1", [25, 15, 13, 11, 10, 13, 13, 0]], ["upsc-cds-gk", [20, 16, 23, 7, 19, 30, 4, 1]]]) for (const seed of ["a", "b", "c"]) {
    const { set } = full(id, seed); assert.ok(set.full, id + set.notes + set.problems); assert.deepEqual(order.map(s => set.ids.filter(q => byId.get(q).subject === s).length), want); if (assam) assert.equal(set.ids.filter(q => byId.get(q).assam).length, assam);
  }
});
test("Tests are not tilted by the learner's weak topics", () => {
  const s = examScope(["apsc-cce-prelims"]), build = attempts => { const r = E.recommend({ ...s, attempts, asOf: "2026-12-26T06:00:00Z" }); return T.build({ kind: "sectional", subject: "polity", examId: "apsc-cce-prelims", ...s, topics: r.topics, seen: new Set(), held: new Set(), sat: new Set(), seed: "z" }).ids; };
  assert.deepEqual(build([]), build(learner(s.questions, 4, .3, .2)));
});
test("When a test is suggested follows coverage, the exam date and the rhythm", () => {
  const at = "2026-12-26T06:00:00Z", ago = d => Date.parse(at) - d * 864e5, base = { asOf: at, daysLeft: null, overallCovered: .7, done: [], canFull: true, canSectional: true, canMixed: true, coverage: [{ id: "p", name: "P", share: .2, covered: .6, level: "Intermediate" }, { id: "h", name: "H", share: .3, covered: .4, level: "Intermediate" }] };
  assert.equal(T.suggest(base).kind, "full"); const s = T.suggest({ ...base, done: [{ kind: "full", at: ago(10) }] }); assert.deepEqual([s.kind, s.subject], ["sectional", "p"]);
  assert.equal(T.suggest({ ...base, overallCovered: .3, coverage: [] }).kind, "mixed"); assert.equal(T.suggest({ ...base, overallCovered: .1, daysLeft: 50 }).reason, "EXAM_NEAR"); assert.equal(T.suggest({ ...base, daysLeft: 5 }).kind, null); assert.equal(T.suggest({ ...base, daysLeft: 15, done: [{ kind: "full", at: ago(1) }, { kind: "sectional", subject: "p", at: ago(2) }] }).kind, null);
});
test("Expected score: the worked example, shown only after two full tests and 60% coverage", () => {
  const x = T.expectedScore([[40, .8], [35, .55], [25, .35]], 2, .5); near(x.marks, 100); near(x.low, 81, .5); near(x.high, 119, .5); assert.ok(!T.mayShowScore(1, .9)); assert.ok(!T.mayShowScore(2, .5)); assert.ok(T.mayShowScore(2, .6));
});

// ---------- section 8 ----------
const model = (attempts, more = {}) => M.create({ engine: E, ...examScope(["apsc-cce-prelims"]), attempts, asOf: "2026-12-26T06:00:00Z", ...more });
const polity = () => examScope(["apsc-cce-prelims"]).questions.filter(q => q.subject === "polity");
test("Bars add up from microtopic to topic to subject to overall", () => {
  const s = examScope(["apsc-cce-prelims"]), m = model(learner(s.questions, 21, .35, .6)); assert.equal(m.subjects.find(x => x.id === "polity").chapters.length, 23);
  let all = 0; for (const x of m.subjects) { let sum = 0; for (const c of x.chapters) { const w = c.items.map(t => (c.asked ? t.asked : 1)); near(c.proved, c.items.reduce((n, t, i) => n + w[i] * (t.enough ? t.credit : 0), 0) / w.reduce((a, b) => a + b)); if (c.asked) sum += c.asked * c.proved; } near(x.proved, sum / x.asked); all += x.asked * x.proved; }
  near(m.overall.proved, all / m.subjects.reduce((n, x) => n + x.asked, 0)); assert.ok(m.overall.proved > .1 && m.overall.proved < 1);
});
test("A right answer never lowers a bar, nor does time, even across finished checks", () => {
  const qs = polity(), r = rng(77); let at = learner(qs.filter(q => q.module < "POL-M012"), 31, .8, .45, Date.UTC(2026, 2, 1), 9e6).slice(0, 220), state; const s = { ...examScope(["apsc-cce-prelims"]) };
  const bars = (list, asOf, st) => { const m = M.create({ engine: E, ...s, subjects: s.subjects.filter(x => x.id === "polity"), attempts: list, asOf, state: st }); return [m.overall.proved, ...m.subjects.flatMap(x => [x.proved, ...x.chapters.map(c => c.proved)])]; };
  // plans with finished checks at several points of the history
  const topics = [...new Set(at.map(a => byId.get(a.questionId).module))].slice(0, 8), plans = {};
  topics.forEach((t, i) => { const mine = at.filter(a => byId.get(a.questionId).module === t); if (mine.length < 8) return; const a = mine[Math.floor(mine.length * r() * .5)].at, b = mine[Math.floor(mine.length * (.6 + r() * .3))].at; plans["p" + i] = { id: "p" + i, topicId: t, startedAt: a, steps: [], practice: [], completedAt: a, result: "mixed", checks: [{ n: 1, ids: [], dueOn: "2026-01-01", outcome: { at: b, correct: 3, total: 5, verdict: "middle" } }] }; });
  state = { v: 1, plans }; assert.ok(Object.keys(plans).length >= 3); let checked = 0;
  for (let n = 5; n < at.length; n += 3) { if (!at[n].correct) continue; const before = bars(at.slice(0, n), new Date(Date.parse(at[n].at) - 1).toISOString(), state), after = bars(at.slice(0, n + 1), at[n].at, state); after.forEach((x, i) => assert.ok(x >= before[i] - 1e-12, at[n].questionId)); checked++; }
  assert.ok(checked > 20); const now = bars(at, "2026-08-01T00:00:00Z", state); assert.deepEqual(bars(at, "2028-08-01T00:00:00Z", state), now);
});
test("Heat maps: past months match running the engine to that date, untested rows stay striped, quiet months keep their value", () => {
  const qs = polity(), at = learner(qs.filter(q => !q.reserved), 13, .6, .6, Date.UTC(2026, 0, 10), 2.4e7).filter(a => !/-0[67]-/.test(a.at.slice(4, 8))), m = model(at), map1 = m.subjectMap(), row = map1.rows.find(r => r.id === "polity");
  assert.equal(map1.by, "month"); assert.equal(map1.columns.length, 12); assert.equal(map1.rows.length, m.subjects.length); assert.ok(map1.rows.filter(r => r.id !== "polity").every(r => r.cells.every(c => c.value === null && c.word === "Not tested" && c.shade === null)));
  for (const j of [3, 6, 10]) { const then = model(at.filter(a => Date.parse(a.at) <= map1.columns[j].to), { asOf: new Date(map1.columns[j].to).toISOString() }).subjects.find(s => s.id === "polity"); near(row.cells[j].covered, then.covered); if (row.cells[j].value !== null) near(row.cells[j].value, then.strength); }
  for (const j of [5, 6]) if (row.cells[j].newAnswers === 0) { assert.equal(row.cells[j].value, row.cells[j - 1].value); if (row.cells[j].value !== null) assert.equal(row.cells[j].change, 0); } assert.ok(row.cells.some(c => c.newAnswers === 0));
  const t = m.topicMap("polity"); assert.equal(t.rows.length, 23); assert.ok(t.rows.every((r, i) => !i || r.asked <= t.rows[i - 1].asked)); const last = t.columns.length - 1; t.rows.forEach((r, i) => { const c = m.subjects.find(s => s.id === "polity").chapters.find(x => x.id === r.id); assert.deepEqual(t.problemsAt(i, last).map(x => x.id), m.problems(c).map(x => x.id)); });
});
test("The first 3 months are shown by week, and shades follow the PDF's limits", () => {
  const at = learner(polity(), 2, .2, .5, Date.UTC(2026, 10, 2), 2e7); assert.equal(model(at, { asOf: "2026-12-26T06:00:00Z" }).columns().by, "week"); assert.equal(model(at, { asOf: "2027-02-03T06:00:00Z" }).columns().by, "month"); assert.deepEqual(model([]).columns().list, []);
  assert.deepEqual([0, 19, 20, 39, 40, 69, 70, 84, 85, 100].map(x => M.band(x).shade), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]); assert.deepEqual([39, 40, 69, 70].map(x => M.band(x).word), ["Weak", "Shaky", "Shaky", "Strong"]);
});
test("Levels: shares add up to 1, 72 and 68 are the turning points", () => {
  for (let s = 0; s <= 100; s++) near(Object.values(M.shares(s)).reduce((a, b) => a + b), 1); near(M.shares(66).Intermediate, .7); near(M.shares(72).Proficient, .6); near(M.shares(68).Intermediate, .6);
});
test("Levels: not placed at first, provisional after 15, never placed as Master, and a run of right answers never lowers one", () => {
  const qs = polity().filter(q => q.eligible && !q.reserved && q.survivor === q.id), order = M.LEVELS, put = (n, right, source, from = 0, d0 = 0) => qs.slice(from, from + n).map((q, i) => ({ questionId: q.id, at: new Date(Date.UTC(2026, 3, 1 + d0 + Math.floor(i / 10), 5, i % 60)).toISOString(), correct: right(i), source }));
  const level = at => model(at).levelOf("polity"); assert.equal(level(put(10, () => true, "prelims")).level, null); const p = level(put(15, () => true, "engine_placement").map(a => ({ ...a, at: day(100) }))); assert.equal(p.level, "Proficient"); assert.equal(p.provisional, true);
  assert.equal(level(put(15, () => false, "engine_placement").map(a => ({ ...a, at: day(100) }))).level, "Novice");
  const r = rng(8), start = put(150, () => r() < .6, "prelims"); let was = level(start).level; for (let k = 10; k <= 300; k += 10) { const now = level([...start, ...put(k, () => true, "prelims", 150, 40)]).level; assert.ok(order.indexOf(now) >= order.indexOf(was)); was = now; }
  let down = level([...start, ...put(200, () => false, "prelims", 150, 40)]).level; assert.equal(down, "Novice");
});

// ---------- saves, predictions, whole-history checks ----------
test("Version 1 saves still open, and other saved fields survive a plan change", () => {
  const s = examScope(["apsc-cce-prelims"]), old = { v: 1, plans: { "plan:POL-M001:2026-12-01T06:00:00.000Z": { id: "plan:POL-M001:2026-12-01T06:00:00.000Z", topicId: "POL-M001", startedAt: "2026-12-01T06:00:00.000Z", updatedAt: "2026-12-01T06:00:00.000Z", examId: "chosen", engine: "1.0.0", before: { correct: 1, total: 5 },
    steps: [{ name: "read", doneAt: "2026-12-01T07:00:00.000Z" }, { name: "practise", doneAt: "2026-12-01T08:00:00.000Z" }], practice: [], completedAt: "2026-12-01T08:00:00.000Z", dueOn: "2026-12-08", checks: [{ n: 1, ids: ["pre-2024-q48", "pre-2022-q18", "pre-2022-q31", "upsc-pre-6", "upsc-pre-9"], opensAt: "2026-12-08T08:00:00.000Z", dueOn: "2026-12-08", outcome: null }], result: null } } };
  const input = { ...s, attempts: [], asOf: "2026-12-10T06:00:00Z", state: old }, r = E.recommend(input); assert.equal(r.next.type, "due_check"); const id = r.next.planId, o = E.openCheck({ ...input, planId: id }); assert.equal(o.plan.checks[0].ids.length, 5);
  const c = E.closeCheck({ ...input, state: { ...o.state, prefs: { exam: 2 }, tests: {} }, planId: id, answers: o.plan.checks[0].ids.map(questionId => ({ questionId, correct: true })) }); assert.equal(c.plan.checks.length, 2); assert.deepEqual(c.state.prefs, { exam: 2 });
});
test("Predictions are saved once a question and compared with the Brier score", () => {
  near(E.predict(null, { options: 4 }).statistics, .5); near(E.predict(null, { options: 4 }).bkt, .575); near(E.predict(judge("WRRWRR"), { options: 4 }).bkt, .8551, 1e-4);
  const s = E.addPredictions(E.addPredictions(null, [{ q: "a", statistics: .8, bkt: .6, correct: true }]), [{ q: "a", statistics: 0, bkt: 0, correct: true }, { q: "b", statistics: .5, bkt: .1, correct: false }]); const b = E.brier(s.predictions); assert.equal(b.count, 2); near(b.statistics, (.04 + .25) / 2); near(b.bkt, (.16 + .01) / 2); assert.equal(E.brier(null).bkt, null);
});
test("Questions in an open test are held back from practice and checks", () => { assert.deepEqual([...E.heldIds({ v: 1, plans: {}, tests: { a: { ids: ["x"] }, b: { ids: ["y"], finishedAt: day(1) }, c: { ids: ["z"], dropped: true } } })], ["x"]); });
