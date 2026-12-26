/* Question picker, version 1. Chooses the best set of questions, not just good single questions.
 *
 * Rules: parishram-engine-rules.pdf, section 6. No storage, network, clock or screen code.
 *
 *   build(request) -> { ok, ids, roles, value, seconds, asked, got, notes, problems }
 *   verify(request, set) -> [] when every hard rule holds, otherwise what is wrong. Shares no code with build.
 *   shareOut(total, weights), roleCounts(size, counts), mixed(...), levelMix(...)
 *
 * The same request and seed always give the same set. It finds a good set quickly, not always the best possible one.
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ParishramPicker = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const VERSION = "1.0.0";
  const CONFIG = Object.freeze({
    weights: Object.freeze({ need: 0.35, exam: 0.20, fresh: 0.15, difficulty: 0.15, due: 0.15 }),   // from the PRD
    ownExamShare: 0.5,            // exam fit: half for being the learner's own paper, half for how often the topic is asked
    swaps: 400,                   // how many swaps to try
    perTopic: 5,                  // in a mixed set, most questions one topic can give before other topics are used
    ownExamOnly: Object.freeze(["upsc-nda-maths"]),
    // Difficulty wanted at each accuracy. Most labels are estimates, so this is only a preference.
    targets: Object.freeze([[0.5, 0], [0.8, 1], [1.01, 2]]),
    // PRD mix for a set of 25 across subjects.
    mix: Object.freeze([["weak", 10], ["earlier", 4], ["recent", 4], ["strong", 3], ["unjudged", 2], ["mixed", 2]]),
    // Practice set of 25 within one subject, by level: whole subject, weak microtopics, rechecking older ones.
    level: Object.freeze({ Novice: [17, 5, 3], Intermediate: [10, 11, 4], Proficient: [5, 15, 5], Master: [15, 2, 8] }),
  });
  const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

  /** Split a whole number by weights; places left over go to the largest remainders, then in the order given. */
  function shareOut(total, weights) {
    const sum = weights.reduce((a, b) => a + b, 0); if (!sum) return weights.map(() => 0);
    const exact = weights.map(w => total * w / sum), out = exact.map(x => Math.floor(x + 1e-9));
    const order = exact.map((x, i) => [x - out[i], i]).sort((a, b) => (Math.abs(b[0] - a[0]) > 1e-9 ? b[0] - a[0] : a[1] - b[1]));
    let left = total - out.reduce((a, b) => a + b, 0);
    for (let k = 0; left > 0; k = (k + 1) % order.length) if (weights[order[k][1]] > 0) { out[order[k][1]]++; left--; }
    return out;
  }
  const roleCounts = (size, counts = CONFIG.mix) => { const n = shareOut(size, counts.map(c => c[1])); return counts.map((c, i) => [c[0], n[i]]); };

  // ---------- step 1: what may be used ----------

  /**
   * request: { questions, size, seed, seconds, secondsEach, exams: [ids], seen, held: Sets of question ids,
   *   topics: Map topicId -> { need 0-1, exam 0-1, p, due: boolean, order: number },
   *   roles:  [{ name, count, topics: [ids], perTopic }]    soft: places a role cannot fill go to "weak", then to any role
   *   quotas: [{ name, field: "subject" | "assam", value, count }]     hard: exactly count, or at least count when min is true
   *   reservedFrom: Set of reserved papers this learner has already sat }
   */
  function units(request) {
    const mine = new Set(request.exams), seen = request.seen || new Set(), held = request.held || new Set(), sat = request.reservedFrom || new Set();
    const open = q => !seen.has(q.id) && !held.has(q.id) && !(q.reserved && !sat.has(q.reserved));
    const sets = new Map(), out = [];
    for (const q of request.questions) {
      if (!q.eligible || !q.scored || q.needsPicture || (q.survivor && q.survivor !== q.id)) continue;
      if (CONFIG.ownExamOnly.includes(q.examId) && !mine.has(q.examId)) continue;
      if (!q.stimulus) { if (request.topics.has(q.module) && open(q)) out.push([q]); }
      else if (sets.has(q.stimulus)) sets.get(q.stimulus).push(q); else sets.set(q.stimulus, [q]);
    }
    for (const s of sets.values()) if (s.every(q => open(q) && request.topics.has(q.module))) out.push(s.sort((a, b) => byText(a.id, b.id)));
    return out;
  }
  function worth(request) {
    const mine = new Set(request.exams), w = CONFIG.weights;
    return q => {
      const t = request.topics.get(q.module), want = CONFIG.targets.find(x => (t.p == null ? 0.65 : t.p) < x[0])[1], gap = Math.abs(want - (q.difficulty == null ? 1 : q.difficulty));
      const fit = CONFIG.ownExamShare * (mine.has(q.examId) ? 1 : 0) + (1 - CONFIG.ownExamShare) * (t.exam || 0);
      return w.need * (t.need || 0) + w.exam * fit + w.fresh * 1 + w.difficulty * (gap === 0 ? 1 : gap === 1 ? 0.5 : 0) + w.due * (t.due ? 1 : 0);
    };
  }
  const matches = (quota, q) => (quota.field === "assam" ? !!q.assam === quota.value : q[quota.field] === quota.value);

  function build(request) {
    const value = worth(request), quotas = request.quotas || [], secondsEach = request.secondsEach || (() => 0), notes = [];
    const pool = units(request).map(u => ({ u, id: u[0].id, n: u.length, value: u.reduce((s, q) => s + value(q), 0) / u.length, tie: hash(request.seed + "|" + u[0].id), seconds: u.reduce((s, q) => s + secondsEach(q), 0),
      topics: new Set(u.map(q => q.module)), counts: quotas.map(k => u.filter(q => matches(k, q)).length) }));
    const roles = (request.roles && request.roles.length ? request.roles : [{ name: "all", count: request.size, topics: [...request.topics.keys()] }]).map(r => ({ ...r, left: r.count, set: new Set(r.topics) }));
    const total = pool.reduce((s, x) => s + x.n, 0), size = Math.min(request.size, total);
    const limit = request.seconds || Infinity, chosen = [], used = new Map(), have = quotas.map(() => 0);
    let count = 0, spent = 0;
    const exact = quotas.filter(k => !k.min);
    // A quota that is exact may not be passed. Places still owed to other quotas may not be used up.
    const owes = (extra, n) => {                                  // places still needed for the quotas, by separate field
      const need = new Map(); quotas.forEach((k, i) => need.set(k.field, (need.get(k.field) || 0) + Math.max(0, k.count - have[i] - extra[i])));
      return Math.max(0, ...need.values()) <= size - count - n;
    };
    const fits = x => count + x.n <= size && spent + x.seconds <= limit && quotas.every((k, i) => k.min || have[i] + x.counts[i] <= k.count) && owes(x.counts, x.n) &&
      (!exact.length || x.u.every(q => exact.some(k => matches(k, q)) || !exact.some(k => k.field === "subject")));
    const add = (x, role) => { chosen.push({ x, role }); x.used = true; count += x.n; spent += x.seconds; x.counts.forEach((c, i) => (have[i] += c)); for (const q of x.u) used.set(q.module, (used.get(q.module) || 0) + 1); };
    const better = (a, b) => (Math.abs(b.value - a.value) > 1e-12 ? b.value - a.value : a.tie - b.tie || byText(a.id, b.id));
    pool.sort(better);
    const fill = (role, places, cap, want = () => true) => {      // spread over topics: none gives more than cap until every topic has had a turn
      for (const x of pool) {
        if (places <= 0) break;
        if (x.used || x.n > places || !want(x) || ![...x.topics].every(t => role.set.has(t)) || !fits(x)) continue;
        if ([...x.topics].some(t => (used.get(t) || 0) + x.n > Math.max(cap, x.n))) continue;
        add(x, role.name); places -= x.n;
      }
      return places;
    };

    // Step 2: the scarcest quota first, then the scarcest role.
    const scarce = (list, stock, need) => list.map((k, i) => [k, stock(k, i) / Math.max(1, need(k, i)), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(a => [a[0], a[2]]);
    const everything = { name: "quota", set: new Set(request.topics.keys()) };
    const caps = role => role.perTopic || Math.max(CONFIG.perTopic, 0);
    const smallQuotas = scarce(quotas, (k, i) => pool.reduce((s, x) => s + x.counts[i], 0), k => k.count);
    const plan = new Map(request.topicCounts || []);              // for tests: how many from each topic, by how often the exam asks it
    if (plan.size) {
      for (const [k, i] of smallQuotas) { let missing = k.count - have[i];
        for (const [t, n] of [...plan].sort((a, b) => b[1] - a[1] || byText(a[0], b[0]))) { if (missing <= 0) break; const room = Math.min(missing, n - (used.get(t) || 0)); if (room > 0) { fill({ name: k.name, set: new Set([t]) }, room, Infinity, x => x.counts[i] === x.n); missing = k.count - have[i]; } } }
      for (const [t, n] of [...plan].sort((a, b) => b[1] - a[1] || byText(a[0], b[0]))) fill({ name: "topic", set: new Set([t]) }, n - (used.get(t) || 0), Infinity);
    } else for (const [r] of scarce(roles, r => pool.reduce((s, x) => s + ([...x.topics].every(t => r.set.has(t)) ? x.n : 0), 0), r => r.count)) if (r.count > 0) r.left = fill(r, r.left, caps(r));
    // Quotas still short, then places a role could not fill: weak topics first, then anything allowed.
    for (const [k, i] of smallQuotas) if (have[i] < k.count) fill({ name: k.name, set: everything.set }, k.count - have[i], Infinity, x => x.counts[i] > 0);
    const spare = roles.reduce((s, r) => s + (plan.size ? 0 : r.left), 0), weak = roles.find(r => r.name === "weak");
    if (spare && weak) fill(weak, Math.min(spare, size - count), Infinity);
    for (const cap of [CONFIG.perTopic, Infinity]) if (count < size) fill({ name: "extra", set: everything.set }, size - count, cap);

    // Step 4: a limited number of swaps, to use up the last places and to raise the total.
    let tries = CONFIG.swaps;
    const replace = (i, x) => { const { x: y, role } = chosen[i]; chosen.splice(i, 1); y.used = false; count -= y.n; spent -= y.seconds; y.counts.forEach((c, k) => (have[k] -= c)); for (const q of y.u) used.set(q.module, used.get(q.module) - 1);
      if (fits(x)) { add(x, role); return true; } add(y, role); chosen.splice(i, 0, chosen.pop()); return false; };
    for (let gap = size - count; gap > 0 && tries > 0;) {         // a gap a passage cannot fill: exchange a single for a pair, and so on
      let done = false;
      for (let i = chosen.length - 1; i >= 0 && !done && tries > 0; i--) for (const x of pool) { if (x.used || x.n <= chosen[i].x.n || x.n > chosen[i].x.n + gap) continue; if (tries-- <= 0) break; if (replace(i, x)) { done = true; break; } }
      if (!done) break; gap = size - count;
    }
    const same = (a, b) => a.n === b.n && [...a.topics].join() === [...b.topics].join() && a.counts.join() === b.counts.join();
    for (let i = 0; i < chosen.length && tries > 0; i++) for (const x of pool) { if (tries <= 0 || better(x, chosen[i].x) >= 0) break; if (!x.used && same(x, chosen[i].x)) { tries--; if (replace(i, x)) break; } }

    // Stable order: subject, then topic, then passage. The caller may shuffle nothing, so the same seed gives the same paper.
    const place = x => { const t = request.topics.get(x.u[0].module); return t.order == null ? 0 : t.order; };
    chosen.sort((a, b) => place(a.x) - place(b.x) || a.x.tie - b.x.tie || byText(a.x.id, b.x.id));
    const ids = chosen.flatMap(c => c.x.u.map(q => q.id)), madeOf = {};
    for (const c of chosen) madeOf[c.role] = (madeOf[c.role] || 0) + c.x.n;
    if (ids.length < request.size) notes.push("Only " + ids.length + " of the " + request.size + " questions asked for are available and new to you.");
    quotas.forEach((k, i) => { if (have[i] < k.count) notes.push("Only " + have[i] + " of the " + k.count + " " + k.name + " questions asked for are available."); });
    const set = { ids, roles: madeOf, value: chosen.reduce((s, c) => s + c.x.value * c.x.n, 0), seconds: spent, asked: request.size, got: ids.length, notes, seed: request.seed };
    // Step 5: checked again by separate code, then frozen.
    set.problems = verify(request, set); set.ok = set.problems.length === 0; set.full = set.ok && ids.length === request.size && !notes.length;
    Object.freeze(set.ids); return Object.freeze(set);
  }

  /** An independent check of every rule that can never be broken. Works only from the ids and the question list. */
  function verify(request, set) {
    const wrong = [], rows = new Map(); for (const q of request.questions) rows.set(q.id, q);
    const picked = set.ids.map(id => rows.get(id)), first = new Map();
    if (set.ids.length !== set.got || set.got > request.size) wrong.push("wrong number of questions");
    if (set.got < request.size && !set.notes.length) wrong.push("a shortage was not reported");
    let time = 0;
    for (const q of picked) {
      if (!q) { wrong.push("unknown question"); continue; }
      const who = q.survivor || q.id;
      if (first.has(who)) wrong.push(q.id + " repeats " + first.get(who)); first.set(who, q.id);
      if (!(q.eligible === true && q.scored === true)) wrong.push(q.id + " has no reliable key");
      if (q.needsPicture) wrong.push(q.id + " needs a picture");
      if (q.examId === "upsc-nda-maths" && !request.exams.some(e => e === "upsc-nda-maths")) wrong.push(q.id + " is NDA maths");
      if (request.held && request.held.has(q.id)) wrong.push(q.id + " is held for a check");
      if (request.seen && request.seen.has(q.id)) wrong.push(q.id + " has been seen");
      if (q.reserved && !(request.reservedFrom && request.reservedFrom.has(q.reserved))) wrong.push(q.id + " is in a reserved paper");
      if (request.secondsEach) time += request.secondsEach(q);
    }
    if (request.seconds && time > request.seconds) wrong.push("does not fit the time");
    const passages = new Set(picked.filter(q => q && q.stimulus).map(q => q.stimulus)), inside = new Set(set.ids);
    for (const q of request.questions) if (q.stimulus && passages.has(q.stimulus) && q.eligible && q.scored && !q.needsPicture && !inside.has(q.id)) wrong.push("the passage of " + q.id + " was split");
    for (const k of request.quotas || []) {
      const n = picked.filter(q => q && (k.field === "assam" ? !!q.assam === k.value : q[k.field] === k.value)).length;
      if (!k.min && n > k.count) wrong.push("too many " + k.name);
      if (n < k.count && !set.notes.some(t => t.includes(k.name))) wrong.push("a shortage of " + k.name + " was not reported");
    }
    return wrong;
  }

  // ---------- what goes in each kind of practice set ----------

  /** The PRD's mixed set across subjects. topics: the engine's judged topics. */
  function mixed(topics, size = 25) {
    const on = topics.filter(t => t.askedInExam > 0), weak = on.filter(t => t.rule === 2), ids = list => list.map(t => t.id), before = new Set(weak.flatMap(t => t.pre || []));
    const lists = { weak: ids(weak), earlier: ids(on.filter(t => before.has(t.id) && t.rule !== 2)), recent: ids(on.filter(t => t.planStatus === "waiting" || (t.planStatus === "closed" && t.ageDays <= 14))),
      strong: ids(on.filter(t => t.secure >= 0.5 && t.learnt >= 0.5)), unjudged: ids(on.filter(t => t.rule === 1)), mixed: ids(on) };
    return roleCounts(size).map(([name, count]) => ({ name, count, topics: lists[name] }));
  }
  /** Within one subject: the level sets blended by the learner's share of each level. shares: { Novice: 0.7, ... }. */
  function levelCounts(shares, size = 25) {
    return shareOut(size, [0, 1, 2].map(i => Object.entries(shares).reduce((s, [name, w]) => s + w * CONFIG.level[name][i], 0)));
  }
  function levelMix(topics, shares, size = 25) {
    const on = topics.filter(t => t.askedInExam > 0), ids = list => list.map(t => t.id), n = levelCounts(shares, size);
    return [{ name: "subject", count: n[0], topics: ids(on) }, { name: "weak", count: n[1], topics: ids(on.filter(t => t.rule === 2)) }, { name: "older", count: n[2], topics: ids(on.filter(t => t.enough && t.rule !== 2 && t.ageDays > 14)) }];
  }
  /** Topic facts the picker needs, from the engine's result. */
  const topicFacts = topics => new Map(topics.map((t, i) => [t.id, { need: t.enough ? t.need : 0.5, exam: t.examWeight || 0, p: t.p, due: t.rule === 5, order: i }]));

  return Object.freeze({ VERSION, CONFIG, build, verify, shareOut, roleCounts, mixed, levelCounts, levelMix, topicFacts });
});
