// Run from the site folder: node --test tests/parishram-engine.test.js
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const E = require("../js/parishram-engine.js");
const root = path.join(__dirname, ".."), near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, a + " is not " + b);
const q = (id, module = "T1", more = {}) => ({ id, module, eligible: true, scored: true, verification: "official", examId: "x", ...more });
const day = (d, h = 6) => new Date(Date.UTC(2026, 0, d, h)).toISOString();
const a = (questionId, at, correct, more = {}) => ({ questionId, at, correct, source: "prelims", ...more });
const topics = [{ id: "T1", title: "One" }, { id: "T2", title: "Two" }], asOf = day(20);
const run = (questions, attempts, more = {}) => E.recommend({ questions, topics, attempts, asOf, examId: "x", ...more });
const T = (r, id = "T1") => r.topics.find(t => t.id === id);

test("PRD p24: BKT six-answer trace, and first step without learning", () => {
  let p = 0.5; for (const c of [0, 1, 1, 0, 1, 1]) p = E.bktStep(p, !!c, true).next;
  near(p, 0.930952832); near(E.bktStep(0.5, false, false).next, 0.117647059);
  assert.throws(() => E.bktStep(0.5, true, true, { L0: .5, T: .1, G: .6, S: .5 }));
});
test("PRD p30: ranking example scores 77, knowledge gap gives 27", () => {
  const r = E.priority({ W: .9, R: .6, F: .5, M: 1, E: .8, D: .5 }); near(r.score, 77); near(r.parts.W, 27);
});
test("Missing ranking inputs are left out, listed and re-weighted", () => {
  const r = E.priority({ W: .5, E: 1 }); near(r.score, 70); assert.deepEqual(r.missing, ["R", "F", "M", "D"]);
  assert.equal(E.priority({}).score, null); assert.throws(() => E.priority({ W: 2 }));
});
test("PRD p20: small-sample correction", () => { near(E.smoothed(2, 2), .75); near(E.smoothed(18, 20), 19 / 22); });
test("PRD p61 A: a new learner gets no weak topics", () => {
  const r = run([q("a"), q("b", "T2")], []); assert.equal(r.needs.length, 0); assert.equal(r.next.type, "try");
  assert.equal(T(r).weak, null); assert.equal(T(r).bkt, null); assert.equal(T(r).evidence, "unassessed"); assert.equal(T(r).label, "Not tested");
});
test("Weak needs 3 questions on 2 days, with softer words until 5", () => {
  const qs = [1, 2, 3, 4, 5].map(i => q("q" + i)), more = many(20, "T1", 50), all = [...qs, ...more];
  const oneDay = qs.map(x => a(x.id, day(1), false)); assert.equal(run(all, oneDay).needs.length, 0);
  const three = qs.slice(0, 3).map((x, i) => a(x.id, day(1 + i), i === 2)); assert.deepEqual(run(all, three).needs, ["T1"]); assert.equal(T(run(all, three)).label, "May need work");
  assert.equal(run(all, three.slice(0, 2)).needs.length, 0); assert.equal(T(run(all, three.slice(0, 2))).label, "Too early");
  const five = qs.map((x, i) => a(x.id, day(1 + i), i === 4)); assert.equal(T(run(all, five)).label, "Needs work");
});
test("Only the first answer counts, including across a known duplicate", () => {
  const r = run([q("a"), q("b", "T1", { survivor: "a" })], [a("a", day(3), true), a("a", day(2), false), a("b", day(4), true), a("a", day(2), false)]);
  assert.equal(T(r).answered, 1); assert.equal(T(r).correct, 0); assert.equal(r.skipped.repeat, 3);
});
test("Unscorable questions, help, future, undated and unknown answers never count", () => {
  const qs = ["a", "b", "c", "d"].map(i => q(i)); qs[0].scored = false;
  const r = run(qs, [a("a", day(1), true), a("b", day(1), true, { helpVisible: true }), a("c", day(25), true), a("d", null, true), a("d", day(5), true), a("zz", day(1), true), null, a("a", day(1), "yes")]);
  assert.equal(r.counted, 0);
  assert.deepEqual(r.skipped, { repeat: 1, unknownQuestion: 1, notScorable: 1, helpUsed: 1, undated: 1, future: 1, unreadable: 2 });
});
test("Imported copies are dropped, and real earlier answers stay undated", () => {
  const im = (picked, correct) => ({ ts: day(9), picked, correct, source: "prelims_migrated" });
  const real = (d, picked, correct) => ({ ts: day(d), picked, correct, source: "prelims" });
  const at = E.fromTracker({ a: [real(2, "B", false), im("B", false)], b: [real(2, "A", true), im("C", false), im("A", true)], c: [im("A", true), real(12, "A", true)], d: null });
  assert.deepEqual(at.map(x => [x.questionId, x.at]), [["a", day(2)], ["b", day(2)], ["b", null], ["c", null], ["c", day(12)]]);
  const r = run([q("a"), q("b"), q("c")], at); assert.equal(r.counted, 1); assert.equal(r.skipped.undated, 2); assert.equal(r.skipped.repeat, 2);
  assert.deepEqual(E.fromTracker(null), []);
});
test("Days are Indian days", () => {
  const r = run([q("a"), q("b")], [a("a", "2026-01-01T18:00:00Z", true), a("b", "2026-01-01T19:00:00Z", true)]); assert.equal(T(r).days, 2);
});
test("BKT can hold back a weak label but cannot create one", () => {
  const go = s => E.judge([...s].map((c, i) => ({ at: day(1 + i), correct: c === "R", source: "prelims", options: 4 })), [], asOf, new Set());
  let held = 0;
  for (let n = 3; n <= 10; n++) for (let m = 0; m < 2 ** n; m++) { const s = [...Array(n)].map((_, i) => (m >> i & 1 ? "R" : "W")).join(""), j = go(s); if (j.rule === 2 && !j.settle) assert.ok(j.weak >= .5, s); if (j.weak >= .5 && j.rule !== 2) { held++; assert.ok(j.learnt > .5, s); } }
  assert.ok(held > 0);
});
test("Old evidence asks for a check and is not turned into a weakness", () => {
  const qs = many(12), at = qs.slice(0, 6).map((x, i) => a(x.id, day(1 + i), true));
  const r = run(qs, at, { asOf: day(60) }); assert.equal(r.actions.find(x => x.topicId === "T1").type, "recheck"); assert.equal(r.needs.length, 0);
});

// ---------- the loop ----------
function many(n, m = "T1", from = 0) { return Array.from({ length: n }, (_, i) => q(m + "-" + String(i + from).padStart(2, "0"), m)); }
const weakNow = qs => qs.slice(0, 5).map((x, i) => a(x.id, day(1 + i % 2), false));
const ctx = (qs, attempts, at, state, more = {}) => ({ questions: qs, topics, attempts, asOf: at, examId: "x", state, ...more });
const through = (qs, attempts, at = day(3)) => { let { state, plan } = E.startPlan({ ...ctx(qs, attempts, at), topicId: "T1" }); for (const s of plan.steps) ({ state, plan } = E.finishStep(state, plan.id, s.name, at)); return { state, plan }; };

test("A plan holds back 5 unseen check questions, apart from practice, and freezes the starting score", () => {
  const qs = many(30), at = weakNow(qs), { state, plan } = E.startPlan({ ...ctx(qs, at, day(3)), topicId: "T1" });
  assert.deepEqual(plan.before, { correct: 0, total: 5 }); const c = plan.checks[0].ids;
  assert.equal(c.length, 5); assert.equal(plan.practice.length, 5); assert.equal(new Set([...c, ...plan.practice, ...at.map(x => x.questionId)]).size, 15);
  const r = E.recommend(ctx(qs, at, day(3), state)); assert.equal(r.next.type, "continue"); assert.equal(T(r).unseen, 20);
  assert.throws(() => E.startPlan({ ...ctx(qs, at, day(3), state), topicId: "T1" }));
});
test("The check opens 7 Indian days after the last step, is late after 14, and cannot be opened early", () => {
  const qs = many(30), at = weakNow(qs); let { state, plan } = E.startPlan({ ...ctx(qs, at, day(3)), topicId: "T1" });
  ({ state, plan } = E.finishStep(state, plan.id, "read", day(3))); assert.equal(plan.dueOn, null);
  ({ state, plan } = E.finishStep(state, plan.id, "practise", day(4, 20)));                     // 5 January, 1:30 am in India
  assert.equal(plan.dueOn, "2026-01-12"); const st = d => E.planStatus(plan, d);
  assert.deepEqual([day(11, 18), day(11, 19), day(19, 18), day(19, 19)].map(st), ["waiting", "check_due", "check_due", "check_late"]);
  assert.throws(() => E.openCheck({ ...ctx(qs, at, day(8), state), planId: plan.id }));
  const again = E.finishStep(state, plan.id, "practise", day(9)); assert.deepEqual(again.state, state);
  assert.equal(E.recommend(ctx(qs, at, day(12), state)).next.type, "due_check");
});
test("Check questions met elsewhere are swapped for unseen ones", () => {
  const qs = many(30), at = weakNow(qs), { state, plan } = through(qs, at), met = plan.checks[0].ids.slice(0, 2);
  const now = [...at, ...met.map(id => a(id, day(6), true))], o = E.openCheck({ ...ctx(qs, now, day(11), state), planId: plan.id });
  const ids = o.plan.checks[0].ids; assert.equal(new Set(ids).size, 5); for (const id of now.map(x => x.questionId)) assert.ok(!ids.includes(id));
});
test("Check results: pass sets a second check, 3 is mixed, 2 is still weak, fewer than 5 claims nothing", () => {
  const qs = many(40), at = weakNow(qs), go = right => { const { state, plan } = through(qs, at), n = right.length; return E.closeCheck({ ...ctx(qs, at, day(11), state), planId: plan.id, answers: plan.checks[0].ids.slice(0, n).map((questionId, i) => ({ questionId, correct: !!right[i] })) }); };
  assert.equal(go([1, 1, 1, 0, 0]).plan.result, "mixed"); assert.equal(go([1, 1, 0, 0, 0]).plan.result, "still_weak"); assert.equal(go([1, 1, 1, 1]).plan.result, "incomplete");
  const ok = go([1, 1, 1, 1, 0]); assert.equal(ok.plan.result, null); assert.equal(ok.plan.checks[1].dueOn, "2026-02-01");
  const second = ok.plan.checks[1].ids; assert.ok(second.every(x => !ok.plan.checks[0].ids.includes(x)));
  const end = E.closeCheck({ ...ctx(qs, at, day(33), ok.state), planId: ok.plan.id, answers: second.map(questionId => ({ questionId, correct: true })) });
  assert.equal(end.plan.result, "holding"); assert.deepEqual(E.closeCheck({ ...ctx(qs, at, day(34), end.state), planId: ok.plan.id, answers: [] }).state, end.state);
});
test("Two failed plans ask for a change of approach, and the next plan adds flashcards", () => {
  const qs = many(60); let at = weakNow(qs), state;
  for (const d of [3, 12]) { let p; ({ state, plan: p } = E.startPlan({ ...ctx(qs, at, day(d), state), topicId: "T1" })); assert.equal(p.steps.some(s => s.name === "cards"), d === 12);
    for (const s of p.steps) ({ state } = E.finishStep(state, p.id, s.name, day(d)));
    ({ state } = E.closeCheck({ ...ctx(qs, at, day(d + 8), state), planId: p.id, answers: p.checks[0].ids.map(questionId => ({ questionId, correct: false })) }));
    at = [...at, ...p.checks[0].ids.map(id => a(id, day(d + 8), false))]; }
  assert.equal(E.recommend(ctx(qs, at, day(21), state)).next.reasonCode, "CHANGE_APPROACH");
});
test("After a checked plan, only answers since it started are judged", () => {
  const qs = many(40), old = weakNow(qs), { state, plan } = through(qs, old);
  const now = [...old, ...plan.practice.map(id => a(id, day(3, 7), true)), ...plan.checks[0].ids.map(id => a(id, day(11), true))];
  const s = E.closeCheck({ ...ctx(qs, now, day(11, 7), state), planId: plan.id, answers: plan.checks[0].ids.map(questionId => ({ questionId, correct: true })) }).state;
  assert.equal(T(E.recommend(ctx(qs, now, day(12), s))).weak, 0); assert.ok(T(E.recommend(ctx(qs, now, day(12)))).weak > 0);
});
test("No check is promised when the bank cannot supply 5 unseen questions", () => {
  const qs = many(9), { plan } = through(qs, weakNow(qs)); assert.equal(plan.checks.length, 0); assert.equal(plan.result, "no_check_available"); assert.equal(plan.practice.length, 4);
});
test("Topics without a note get no reading step, and picture questions are never picked", () => {
  const qs = many(30); qs.slice(5, 20).forEach(x => (x.needsPicture = true)); const t2 = [{ id: "T1", title: "One", note: false }];
  const { plan } = E.startPlan({ ...ctx(qs, weakNow(qs), day(3)), topics: t2, topicId: "T1" }); assert.deepEqual(plan.steps.map(s => s.name), ["practise"]);
  const no = new Set(qs.filter(x => x.needsPicture).map(x => x.id)); assert.ok([...plan.practice, ...plan.checks[0].ids].every(x => !no.has(x)));
});
test("A weak earlier topic is placed before the weak topic that needs it, and circular links end", () => {
  const qs = [...many(30), ...many(30, "T2")], at = [...weakNow(qs), ...weakNow(qs.slice(30))];
  const own = qs.map(x => ({ ...x }));
  const go = (p1, p2) => run(own, at, { topics: [{ id: "T1", title: "One", pre: p1 }, { id: "T2", title: "Two", pre: p2 }] }).needs;
  assert.deepEqual(go(["T2"], []), ["T2", "T1"]); assert.deepEqual(go([], ["T1"]), ["T1", "T2"]); assert.deepEqual(go(["T2"], ["T1"]), go([], []));   // a circle is ignored
});
test("Five answers in one day: the topic rests until tomorrow", () => {
  const qs = many(20), at = qs.slice(0, 5).map(x => a(x.id, day(20, 1), true)); const has = r => r.actions.some(x => x.topicId === "T1");
  assert.ok(!has(run(qs, at))); assert.ok(has(run(qs, at, { asOf: day(21) })));
});
test("Diagnostics answers count once, through the bank question or the topic", () => {
  const map = { "apsc:1": ["T1-00", "T1", "B"], "apsc:2": [null, "T2", "A"], "apsc:3": [null, null, "C"], "apsc:4": ["T1-01", null, "A"] };
  const got = E.fromDiagnostic("apsc", { completed_at: day(5), responses: { 1: { selected: "B" }, 2: { selected: "C" }, 3: { selected: "C" }, 4: { selected: null } } }, map);
  assert.equal(got.length, 2); const r = run(many(5), [...got, a("T1-00", day(6), false)]);
  assert.equal(T(r).correct, 1); assert.equal(T(r).answered, 1); assert.equal(T(r, "T2").answered, 1); assert.equal(T(r, "T2").correct, 0);
});
test("An answer saved after opening a hint is left out", () => {
  const at = E.fromTracker({ "T1-00": [{ ts: day(2), picked: "A", correct: true, source: "engine_practice_help" }] }); assert.equal(run(many(3), at).skipped.helpUsed, 1);
});
// ---------- the real question map ----------
const map = JSON.parse(fs.readFileSync(path.join(root, "content/engine/skill-map.json")));
const real = map.questions.map(r => ({ id: r[0], module: r[2], eligible: !!(r[3] & 1), scored: !!(r[3] & 1), verification: r[3] & 2 ? "official" : "other", needsPicture: !!(r[3] & 4), assam: !!(r[3] & 8), examId: map.exams[r[4]], subject: map.subjects[r[1]].id, survivor: r[6] || r[0], options: r[8], difficulty: r[9], stimulus: r[10] || null, reserved: r[11] ? map.papers[r[11] - 1].id : null }));
test("Every question has a topic and a competency that exists", () => {
  const read = p => JSON.parse(fs.readFileSync(path.join(root, p))), tags = read("data/competency/question-tags.json").tags;
  const known = new Set(fs.readdirSync(path.join(root, "data/taxonomy-v2")).flatMap(f => (read("data/taxonomy-v2/" + f).tier2_competencies || []).map(c => c.competency_id)));
  const extra = JSON.stringify(read("data/competency/extensions.json")); for (const m of extra.matchAll(/"([A-Z]+-X\d+)"/g)) known.add(m[1]);   // topics the taxonomy lacks
  const t = new Set(map.subjects.flatMap(s => s.topics.map(x => x.id))), ids = new Set(real.map(x => x.id)); assert.equal(ids.size, map.questions.length);
  for (const r of map.questions) { assert.ok(t.has(r[2]), r[0]); assert.ok(known.has(r[5]), r[0] + " " + r[5]); assert.equal(tags[r[0]].competencyId, r[5]); if (r[6]) assert.ok(ids.has(r[6])); }
  for (const p of read("content/packs/index.json").packs) for (const x of read(`content/packs/${p}/items.json`)) assert.ok(ids.has(x.id) && x.competencyId);
  for (const x of read("content/app/bank-index.json")) assert.ok(ids.has(x.id));
});
test("Every subject: same result in any input order, no input changed, every answer accounted for", () => {
  for (const sub of map.subjects) {
    const mine = new Set(sub.topics.map(t => t.id)), qs = real.filter(x => mine.has(x.module)); let s = 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    const at = qs.flatMap((x, i) => rnd() < .6 ? [a(x.id, new Date(Date.UTC(2026, 9, 1) + i * 3e6).toISOString(), rnd() < .45)] : []);
    const input = { questions: qs, topics: sub.topics.map(t => ({ ...t, note: !!t.note })), attempts: at, asOf: "2026-12-26T12:00:00Z", examId: "apsc-cce-prelims" };
    const before = JSON.stringify(input), one = E.recommend(input);
    assert.deepEqual(E.recommend({ ...input, attempts: [...at].reverse(), questions: [...qs].reverse() }), one, sub.id);
    assert.equal(JSON.stringify(input), before); assert.ok(one.topics.some(t => t.rule === 2), sub.id);
    assert.equal(one.counted + Object.values(one.skipped).reduce((x, y) => x + y), at.length);
    const done = E.startPlan({ ...input, topicId: one.topics.find(t => t.rule === 2).id }).plan; assert.ok(done.steps.length > 0);
  }
});
