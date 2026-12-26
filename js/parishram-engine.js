/* Parishram learning engine, version 2.0.0
 *
 * All rules, for all subjects. Answer history in; evidence, ranked next steps, plans, checks and outcomes out.
 * No storage, network, clock or screen code: the caller passes them in, so the same input always gives the
 * same output, in the browser now and on a server later.
 *
 *   history   fromTracker(attemptHistory), fromDiagnostic(testId, saved, map)
 *   judging   recommend({questions, topics, attempts, asOf, examIds, state})
 *             statistics lead, BKT gives a second opinion, topic links set the order
 *   the loop  startPlan -> finishStep -> (7 days) -> check -> (21 days) -> second check
 *   the day   dailyPlan(result, {minutes, booked, cardsDue})
 *
 * "Topic" here is the unit the engine judges. For subjects with chapters it is the microtopic.
 * Rules come from parishram-engine-rules.pdf, sections 4 and 5.
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ParishramEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERSION = "2.0.0", STATE_VERSION = 1, DAY = 86400000;
  // Every rule's number lives here. They are starting settings, not proven values.
  const CONFIG = Object.freeze({
    minQuestions: 3,          // distinct questions before a topic is judged
    minDays: 2,               // on at least this many different days
    firmQuestions: 5,         // below this say "may need work", from here "needs work"
    recentAnswers: 20,        // accuracy uses the latest this many
    truth: 0.5,               // a fuzzy score at or above this counts as true
    moveOnQuestions: 10,      // answers needed before "move on"
    settleSize: 5, settleFail: 2, settlePass: 4,        // methods disagree: of 5 new answers, 0-2 plan, 3 normal, 4-5 no plan
    timedAnswers: 3,          // correct timed answers before any speed advice
    dayOffsetMinutes: 330,    // days are counted in Indian time
    practiceSize: 5, checkSize: 5,
    checkAfterDays: 7, checkLateAfterDays: 14,          // first check, and when it counts as late
    secondCheckAfterDays: 21,                           // after a passed first check
    passMark: 4, failMark: 2,                           // of 5: pass at 4+, fail at 2 or fewer
    stopAfterFails: 2,                                  // then change approach, do not repeat the same plan
    fuzzy: Object.freeze({ weakTop: 0.70, weakWidth: 0.40, secureFrom: 0.60, secureWidth: 0.25, learntFrom: 0.60, learntWidth: 0.25, slowWidth: 0.50, oldAfterDays: 14, oldWidth: 32 }),
    credit: Object.freeze({ from: 0.30, width: 0.55, cap: 0.50 }),       // section 8: one number for each microtopic
    minutes: Object.freeze({ read: 6, cards: 6, practise: 6, review: 6, plan: 12, try: 6, settle: 6, timed: 6, recheck: 6, due_check: 6, flashcards: 6 }),
    value: Object.freeze({ probe: 50, timed: 40, recheck: 40, flashcards: 40 }),   // a plan's value is its priority score
    probeShare: 5,            // at least one task in this many goes to a topic not yet judged
    weights: Object.freeze({ W: 0.30, R: 0.15, F: 0.10, M: 0.15, E: 0.20, D: 0.10 }),
    bkt: Object.freeze({ L0: 0.50, T: 0.10, G: 0.25, S: 0.10 }),         // G is 1 / options when the number of options is known
    // Seconds a question, by paper. CDS GK, NDA GAT, CAPF and APSC allied are left out until their exam time is confirmed.
    seconds: Object.freeze({ "apsc-cce-prelims": 72, "upsc-cse-prelims-gs1": 72, "upsc-cds-maths": 72, "upsc-nda-maths": 75,
      "sbi-po-prelims": Object.freeze({ mathematics: 40, reasoning: 40, english: 30 }) }),
    ownExamOnly: Object.freeze(["upsc-nda-maths"]),     // never given to a learner of another exam
    keepPredictions: 5000,
  });

  const clip = x => Math.min(1, Math.max(0, x));
  const smoothed = (correct, total) => (correct + 1) / (total + 2);
  // Rounding to 9 places stops 0.7 - 0.5 = 0.19999999999999996 from missing a limit it should meet.
  const tidy = x => Math.round(x * 1e9) / 1e9;
  const F = CONFIG.fuzzy;
  const weak = p => clip(tidy((F.weakTop - p) / F.weakWidth));
  const secure = p => clip(tidy((p - F.secureFrom) / F.secureWidth));
  const learnt = b => clip(tidy((b - F.learntFrom) / F.learntWidth));
  const slow = r => clip(tidy((1 - r) / F.slowWidth));
  const old = days => clip(tidy((days - F.oldAfterDays) / F.oldWidth));
  const and = Math.min;
  const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const usable = q => !!(q.eligible && q.scored);
  const isCopy = q => !!(q.survivor && q.survivor !== q.id);
  /** Can this question be given to a learner of these exams? NDA maths stays with NDA. */
  const canAsk = (q, mine) => usable(q) && !q.needsPicture && !isCopy(q) && !(CONFIG.ownExamOnly.includes(q.examId) && !mine.has(q.examId));
  const examsOf = input => new Set(input.examIds || (input.examId ? [input.examId] : []));
  const official = q => q.verification === "official" || q.verification === "owner_verified";
  const identity = q => q.survivor || q.id;
  const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString();
  const daysBetween = (a, b) => Math.floor((Date.parse(b) - Date.parse(a)) / DAY);
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

  function validBkt(k) {
    return [k.L0, k.T, k.G, k.S].every(Number.isFinite) && k.L0 >= 0 && k.L0 <= 1 && k.T >= 0 && k.T <= 1 &&
      k.G > 0 && k.G < 1 && k.S > 0 && k.S < 1 && k.G + k.S < 1;
  }
  /** One BKT step. taught: feedback was given, so the learner may have moved to "known". */
  function bktStep(p, correct, taught, k = CONFIG.bkt, options) {
    if (options >= 2) k = Object.assign({}, k, { G: 1 / options });
    if (!validBkt(k)) throw new Error("Invalid BKT settings");
    const predicted = p * (1 - k.S) + (1 - p) * k.G;
    const after = correct ? p * (1 - k.S) / predicted : p * k.S / (1 - predicted);
    return { predicted, after, next: after + (1 - after) * (taught ? k.T : 0) };
  }

  /** PRD ranking score. Inputs that are missing are left out, and the rest are re-weighted. */
  function priority(inputs, weights = CONFIG.weights) {
    let top = 0, bottom = 0;
    const parts = {}, missing = [];
    for (const key of Object.keys(weights)) {
      const v = inputs[key];
      if (v === undefined || v === null) { missing.push(key); continue; }
      if (!(v >= 0 && v <= 1)) throw new Error("Ranking input " + key + " must be between 0 and 1");
      parts[key] = weights[key] * v; top += parts[key]; bottom += weights[key];
    }
    if (!bottom) return { score: null, parts, missing };
    for (const key of Object.keys(parts)) parts[key] = 100 * parts[key] / bottom;
    return { score: 100 * top / bottom, parts, missing };
  }

  const dayOf = (iso, config) => new Date(Date.parse(iso) + config.dayOffsetMinutes * 60000).toISOString().slice(0, 10);
  function evidenceLabel(n, days, config) {
    if (n === 0) return "unassessed";
    if (n < config.minQuestions || days < config.minDays) return "insufficient";
    return n < config.firmQuestions ? "preliminary" : n < 10 ? "developing" : n < 20 ? "moderate" : "substantial";
  }

  /** The 5th to 95th percentile of Beta(correct + 1, wrong + 1): the range the true accuracy probably lies in. */
  function range(correct, total) {
    const a = correct + 1, n = total + 1;                        // whole numbers, so the Beta tail is a binomial sum
    const below = x => { let sum = 0, term = Math.pow(1 - x, n); for (let j = 0; j <= n; j++) { if (j >= a) sum += term; term *= (n - j) / (j + 1) * x / (1 - x); } return sum; };
    const at = share => { let lo = 0, hi = 1; for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (below(mid) < share) lo = mid; else hi = mid; } return (lo + hi) / 2; };
    return [at(0.05), at(0.95)];
  }

  // ---------- history ----------

  /**
   * The app's saved attemptHistory ({questionId: [{ts, picked, correct, source}]}) as attempts.
   * The old pages import earlier practice once, as "prelims_migrated", stamped with the import time.
   * An import that repeats an answer already saved with its real time is a copy, so it is dropped.
   * Any other import is a real earlier answer whose date is unknown, so it is passed on without one.
   */
  function fromTracker(history) {
    if (!history || typeof history !== "object") return [];
    return Object.entries(history).flatMap(([questionId, list]) => {
      const rows = (Array.isArray(list) ? list : []).filter(a => a && typeof a === "object");
      const imported = a => a.source === "prelims_migrated";
      const isCopy = a => rows.some(b => !imported(b) && b.picked === a.picked && Date.parse(b.ts) <= Date.parse(a.ts));
      return rows.filter(a => !imported(a) || !isCopy(a))
        .map(a => ({ questionId, at: imported(a) ? null : a.ts, correct: a.correct, picked: a.picked, source: a.source, seconds: a.sec > 0 ? a.sec : null,
          helpVisible: /_help$/.test(a.source) }));      // an answer given after opening a hint is saved with this ending
    });
  }
  /** A saved Diagnostics result. map: {"apsc:1": [bank question id or null, topic id or null, answer]}. */
  function fromDiagnostic(testId, saved, map) {
    if (!saved || typeof saved.responses !== "object" || !saved.responses) return [];
    return Object.entries(saved.responses).flatMap(([n, r]) => {
      const link = map[testId + ":" + n];
      if (!link || !r || !r.selected || !(link[0] || link[1])) return [];
      return [{ questionId: link[0] || "diagnostic:" + testId + ":" + n, topicId: link[0] ? undefined : link[1],
        at: saved.completed_at, correct: r.selected === link[2], picked: r.selected, source: "diagnostic_exam", seconds: r.time_spent_sec > 0 ? r.time_spent_sec : null }];
    });
  }

  /** Keep the first dated answer to each question, and say why everything else was left out. */
  function selectEvidence(attempts, questionById, asOf) {
    const skipped = { repeat: 0, unknownQuestion: 0, notScorable: 0, helpUsed: 0, undated: 0, future: 0, unreadable: 0 };
    const limit = Date.parse(asOf), seen = new Set(), used = [];
    const time = t => (Number.isNaN(t) ? -Infinity : t);
    const sorted = attempts.map((a, i) => ({ a, i, t: Date.parse(a && a.at) })).sort((x, y) =>
      (time(x.t) - time(y.t)) || byText(String(x.a && x.a.questionId), String(y.a && y.a.questionId)) || x.i - y.i);
    for (const { a, t } of sorted) {
      if (!a || typeof a.questionId !== "string" || typeof a.correct !== "boolean") { skipped.unreadable++; continue; }
      if (t > limit) { skipped.future++; continue; }
      const q = questionById.get(a.questionId) || (a.topicId ? { id: a.questionId, module: a.topicId, eligible: true, scored: true, verification: "other" } : null);
      if (!q) { skipped.unknownQuestion++; continue; }
      const id = identity(q);
      if (seen.has(id)) { skipped.repeat++; continue; }
      seen.add(id);                                             // the learner has now seen it, whatever happens next
      if (Number.isNaN(t)) { skipped.undated++; continue; }
      if (!usable(q)) { skipped.notScorable++; continue; }
      if (a.helpVisible === true) { skipped.helpUsed++; continue; }
      used.push({ topicId: q.module, questionId: id, at: a.at, correct: a.correct, official: official(q), source: a.source || "unknown", options: q.options || 0,
        seconds: a.seconds > 0 && !q.stimulus ? a.seconds : null, examId: q.examId || null, subject: q.subject || null });
    }
    return { used, skipped, seen };
  }

  // ---------- judging one topic ----------

  // Practice shows the explanation, so the learner may have learnt from it. Tests and checks show nothing until the end.
  const wasTaught = source => !/mock|paper|exam|check|diagnostic|placement/.test(source);
  const median = list => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
  /** Seconds the paper allows: the question's own paper if we know it, otherwise the learner's. */
  function secondsAllowed(examId, subject, mine, config = CONFIG) {
    const of = id => { const x = config.seconds[id]; return x && typeof x === "object" ? x[subject] || null : x || null; };
    return of(examId) || [...mine].map(of).find(Boolean) || null;
  }
  /** Plans whose check has been answered in full, as [when the plan started, when the check closed]. */
  const checkedWindows = plans => plans.flatMap(p => { const c = p.checks.find(x => x.outcome && x.outcome.total === CONFIG.checkSize); return c ? [[Date.parse(p.startedAt), Date.parse(c.outcome.at)]] : []; });

  function accuracy(rows, from, config) {
    const list = rows.filter(r => Date.parse(r.at) >= from).slice(-config.recentAnswers), right = list.filter(r => r.correct).length;
    return { right, total: list.length, p: smoothed(right, list.length) };
  }
  /** After a finished check only answers since that plan began count, so old mistakes do not hold a learner back for ever. */
  function current(rows, windows, at, config) {
    const from = Math.max(-Infinity, ...windows.filter(w => w[1] <= at).map(w => w[0])), since = accuracy(rows, from, config);
    return since.total ? since : accuracy(rows, -Infinity, config);
  }

  /**
   * Judge one topic from its counted answers, oldest first. Everything a screen shows about the topic comes from here.
   * rule: 1 too little evidence, 2 plan, 3 methods disagree, 4 slow, 5 old, 6 move on, 7 normal practice.
   */
  function judge(rows, plans, asOf, mine, config = CONFIG) {
    const windows = checkedWindows(plans), n = rows.length;
    let b = config.bkt.L0, settleFrom = -1;
    const days = new Set(), expected = [];
    const disagree = (w, s, l) => and(w, 1 - l) < config.truth && ((w >= config.truth && l > config.truth) || (s >= config.truth && 1 - l >= config.truth));
    rows.forEach((r, i) => {
      const step = bktStep(b, r.correct, wasTaught(r.source), config.bkt, r.options);
      expected.push(step.predicted); b = step.next; days.add(dayOf(r.at, config));
      if (settleFrom < 0 && i + 1 >= config.minQuestions && days.size >= config.minDays) {
        const p = current(rows.slice(0, i + 1), windows, Date.parse(r.at), config).p;
        if (disagree(weak(p), secure(p), learnt(b))) settleFrom = i + 1;
      }
    });
    const enough = n >= config.minQuestions && days.size >= config.minDays;
    const last = n ? rows[n - 1].at : null, ageDays = last ? daysBetween(last, asOf) : null;
    const now = n ? current(rows, windows, Date.parse(asOf), config) : null, p = now && now.p;
    const ratios = rows.filter(r => r.correct && r.seconds).map(r => [r.seconds, secondsAllowed(r.examId, r.subject, mine, config)]).filter(x => x[1]).map(x => x[0] / x[1]);
    const out = { answered: n, correct: rows.filter(r => r.correct).length, days: days.size, enough, evidence: evidenceLabel(n, days.size, config),
      p, recent: now && { correct: now.right, total: now.total }, bkt: n ? b : null, weak: n ? weak(p) : null, secure: n ? secure(p) : null, learnt: n ? learnt(b) : null, notLearnt: n ? 1 - learnt(b) : null,
      timed: ratios.length, slow: ratios.length >= config.timedAnswers ? slow(1 / median(ratios)) : null, old: n ? old(ageDays) : null, lastAnswered: last, ageDays, rule: 1, need: null, settle: null, credit: null };
    if (!enough) return out;
    // Credit uses whichever of these windows is kinder, so closing a check with a right answer can never lower a bar.
    const best = Math.max(...[-Infinity, ...windows.filter(w => w[1] <= Date.parse(asOf)).map(w => w[0])].map(f => accuracy(rows, f, config)).filter(x => x.total).map(x => x.p));
    out.credit = clip(tidy((best - config.credit.from) / config.credit.width));
    if (out.learnt < config.truth) out.credit = Math.min(out.credit, config.credit.cap);
    out.need = and(out.weak, out.notLearnt);
    if (out.need >= config.truth) out.rule = 2;
    else if (disagree(out.weak, out.secure, out.learnt)) {
      // Once per topic: the first 5 answers after the methods first disagreed settle it.
      const fresh = rows.slice(settleFrom, settleFrom + config.settleSize), right = fresh.filter(r => r.correct).length;
      out.settle = { answered: fresh.length, correct: right, left: config.settleSize - fresh.length };
      if (out.settle.left) out.rule = 3;
      else if (right <= config.settleFail) { out.rule = 2; out.need = Math.max(out.weak, config.truth); }   // the new answers have overruled BKT
      else out.rule = 7;
    } else if (and(out.secure, out.learnt) >= config.truth) {
      if (out.slow !== null && out.slow >= config.truth) out.rule = 4;
      else if (out.old >= config.truth) out.rule = 5;
      else out.rule = n >= config.moveOnQuestions ? 6 : 7;
    } else out.rule = 7;
    return out;
  }
  /** What to call a topic on screen. Rule 7 has no label. */
  function label(t, config = CONFIG) {
    if (!t.answered) return "Not tested";
    return ["", "Too early", t.answered < config.firmQuestions ? "May need work" : "Needs work", "Not clear yet", "Right but slow", "Refresh due", "Secure", ""][t.rule];
  }

  // ---------- questions that can be given ----------

  /**
   * Unseen questions for one topic, as sets that must stay together. A passage's questions are given whole or not at all,
   * so a passage is left out if part of it is taken, belongs to another topic or is longer than a set of 5.
   */
  function stockOf(questions, mine, taken, config = CONFIG) {
    const passages = new Map(), topics = new Map();
    const add = (id, unit) => { const list = topics.get(id); if (list) list.push(unit); else topics.set(id, [unit]); };
    for (const q of questions) {
      if (!canAsk(q, mine)) continue;
      if (q.stimulus) { const list = passages.get(q.stimulus); if (list) list.push(q); else passages.set(q.stimulus, [q]); }
      else if (!q.reserved && !taken.has(q.id)) add(q.module, [q]);
    }
    for (const unit of passages.values()) if (unit.length <= config.practiceSize && unit.every(q => q.module === unit[0].module && !q.reserved && !taken.has(q.id))) add(unit[0].module, unit);
    return topics;
  }
  /** Take whole units in order until n questions are filled exactly, or as many as can be. */
  function fill(units, n) {
    const reach = [new Set([0])];                                // reach[i]: totals the last i units can make
    for (let i = units.length - 1; i >= 0; i--) { const s = new Set(reach[0]); for (const x of reach[0]) if (x + units[i].length <= n) s.add(x + units[i].length); reach.unshift(s); }
    let left = Math.max(...reach[0]); const out = [];
    units.forEach((u, i) => { if (u.length <= left && reach[i + 1].has(left - u.length)) { out.push(...u); left -= u.length; } });
    return out;
  }
  function pick(questions, topicId, mine, avoid, n, seed, officialFirst) {
    const units = (stockOf(questions.filter(q => q.module === topicId || q.stimulus), mine, avoid).get(topicId) || []).map(u => [...u].sort((a, b) => byText(a.id, b.id)));
    units.sort((a, b) => (officialFirst ? official(b[0]) - official(a[0]) : 0) || hash(seed + a[0].id) - hash(seed + b[0].id) || byText(a[0].id, b[0].id));
    return fill(units, n).map(q => q.id);
  }

  // ---------- evidence and ranking ----------

  /** Links that go round in a circle are ignored until someone has reviewed them. */
  function straightLinks(topics) {
    const pre = new Map(topics.map(t => [t.id, t.pre || []]));
    const leads = (from, to, seen = new Set()) => from === to || (!seen.has(from) && (seen.add(from), (pre.get(from) || []).some(x => leads(x, to, seen))));
    return new Map(topics.map(t => [t.id, (t.pre || []).filter(p => pre.has(p) && p !== t.id && !leads(p, t.id))]));
  }
  /** Past questions on each topic in the learner's exam. A duplicated question counts once. */
  function askedCounts(questions, mine) {
    const asked = new Map();
    for (const q of questions) if (!isCopy(q) && mine.has(q.examId)) asked.set(q.module, (asked.get(q.module) || 0) + 1);
    return asked;
  }
  /** Counted answers by topic, oldest first, with why the others were left out. */
  function evidence(input) {
    const chosen = selectEvidence(input.attempts || [], new Map(input.questions.map(q => [q.id, q])), input.asOf), byTopic = new Map();
    for (const e of chosen.used) byTopic.has(e.topicId) ? byTopic.get(e.topicId).push(e) : byTopic.set(e.topicId, [e]);
    return Object.assign(chosen, { byTopic });
  }

  function recommend(input) {
    const config = Object.assign({}, CONFIG, input.config || {});
    if (Number.isNaN(Date.parse(input.asOf))) throw new Error("asOf must be a date");
    const asOf = input.asOf, state = readState(input.state), mine = examsOf(input), plans = state.plans;
    const { used, skipped, seen, byTopic } = evidence(input);
    const asked = askedCounts(input.questions, mine), most = Math.max(0, ...input.topics.map(t => asked.get(t.id) || 0));
    const stock = stockOf(input.questions, mine, new Set([...seen, ...heldIds(input.state)]), config), links = straightLinks(input.topics);

    const topics = input.topics.map(topic => {
      const rows = byTopic.get(topic.id) || [], own = plans.filter(p => p.topicId === topic.id), plan = own[own.length - 1] || null;
      const found = judge(rows, own, asOf, mine, config), checked = own.flatMap(p => p.checks).filter(c => c.outcome && c.outcome.total === config.checkSize), lastCheck = checked[checked.length - 1];
      return Object.assign({ id: topic.id, title: topic.title, note: topic.note !== false, pre: links.get(topic.id) }, found, {
        officialShare: rows.length ? rows.filter(r => r.official).length / rows.length : null,
        examWeight: most ? (asked.get(topic.id) || 0) / most : null, askedInExam: asked.get(topic.id) || 0,
        retention: lastCheck ? 1 - lastCheck.outcome.correct / lastCheck.outcome.total : null,
        unseen: (stock.get(topic.id) || []).reduce((n, u) => n + u.length, 0),
        restToday: found.answered >= config.minQuestions && found.days < config.minDays && dayOf(found.lastAnswered, config) === dayOf(asOf, config),
        plan: plan ? plan.id : null, planStatus: plan ? planStatus(plan, asOf, config) : null,
        fails: own.filter(x => x.result === "still_weak").length, label: label(found, config),
      });
    });
    const byId = new Map(topics.map(t => [t.id, t])), isWeak = t => t.rule === 2, weakTopics = topics.filter(isWeak), anyLinks = topics.some(t => t.pre.length);
    for (const t of topics) {
      t.blocks = weakTopics.filter(x => x.id !== t.id && x.pre.includes(t.id)).map(x => x.id);
      const rank = t.enough ? priority({ W: t.need, R: t.retention, F: t.slow, E: t.examWeight, D: anyLinks && weakTopics.length ? t.blocks.length / weakTopics.length : null }, config.weights) : null;
      t.priority = rank && rank.score; t.priorityParts = rank && rank.parts; t.notUsed = rank && rank.missing;
    }

    // Never suggest a topic the chosen exam has not asked about. Checks and plans already begun still go on.
    const focus = input.focus ? new Set(input.focus) : null, shown = t => !focus || focus.has(t.id);
    const free = t => shown(t) && !["active", "waiting", "check_due", "check_late"].includes(t.planStatus) && (!most || t.askedInExam > 0);
    const order = (a, b) => b.priority - a.priority || byText(a.lastAnswered, b.lastAnswered) || byText(a.id, b.id);
    const needs = weakTopics.filter(free).sort(order), ordered = [], visiting = new Set();
    const put = t => {                                            // an earlier weak topic goes before the topic that needs it
      if (ordered.includes(t) || visiting.has(t.id)) return;
      visiting.add(t.id); for (const id of t.pre) { const e = byId.get(id); if (e && needs.includes(e)) put(e); }
      visiting.delete(t.id); ordered.push(t);
    };
    needs.forEach(put);
    const unjudged = topics.filter(t => t.rule === 1 && !t.restToday && t.unseen > 0 && free(t))
      .sort((a, b) => (b.examWeight || 0) - (a.examWeight || 0) || b.answered - a.answered || byText(a.id, b.id));
    const by = rule => topics.filter(t => t.rule === rule && t.unseen > 0 && free(t));

    const open = plans.map(p => ({ p, s: planStatus(p, asOf, config), t: byId.get(p.topicId) })).filter(x => x.t && shown(x.t));
    const act = (type, reasonCode, t, value, extra) => Object.assign({ type, reasonCode, topicId: t.id, title: t.title, value, priority: t.priority, minutes: config.minutes[type] || 0 }, extra);
    const probe = (t, code) => act("try", code, t, config.value.probe * (t.examWeight || 0), { unjudged: true });
    const actions = [
      ...open.filter(x => x.s === "check_late" || x.s === "check_due").sort((a, b) => byText(a.p.dueOn, b.p.dueOn) || byText(a.p.id, b.p.id)).map(x => act("due_check", x.s === "check_late" ? "CHECK_LATE" : "CHECK_DUE", x.t, null, { planId: x.p.id })),
      ...open.filter(x => x.s === "active").map(x => act("continue", "PLAN_UNFINISHED", x.t, null, { planId: x.p.id, minutes: Math.min(config.minutes.plan, x.p.steps.filter(s => !s.doneAt).reduce((n, s) => n + config.minutes[s.name], 0)) })),
      ...ordered.flatMap(t => [
        ...t.pre.map(id => byId.get(id)).filter(e => unjudged.includes(e)).map(e => probe(e, "PROBE_EARLIER_TOPIC")),
        act("revise", t.fails >= config.stopAfterFails ? "CHANGE_APPROACH" : t.blocks.length ? "WEAK_AND_NEEDED_FIRST" : "WEAK_WITH_ENOUGH_EVIDENCE", t, t.priority, { minutes: config.minutes.plan })]),
      ...by(3).sort((a, b) => b.examWeight - a.examWeight || byText(a.id, b.id)).map(t => act("settle", "METHODS_DISAGREE", t, config.value.probe * (t.examWeight || 0))),
      ...by(4).sort((a, b) => b.slow - a.slow || byText(a.id, b.id)).map(t => act("timed", "RIGHT_BUT_SLOW", t, config.value.timed * t.slow)),
      ...unjudged.map(t => probe(t, t.answered ? "NOT_ENOUGH_EVIDENCE" : "NOT_TRIED")),
      ...by(5).sort((a, b) => b.ageDays - a.ageDays || byText(a.id, b.id)).map(t => act("recheck", "EVIDENCE_IS_OLD", t, config.value.recheck * t.old)),
    ].filter((a, i, all) => all.findIndex(b => b.type === a.type && b.topicId === a.topicId) === i);
    return { engineVersion: VERSION, asOf, examIds: [...mine], counted: used.length, skipped, next: actions[0] || null, actions, topics,
      needs: ordered.map(t => t.id), judged: topics.filter(t => t.enough).length, seen: [...seen].sort() };
  }

  // ---------- the loop: plan, practise, check, check again ----------

  // Saved as {v, plans: {id: plan}, tests, booked, predictions, ...}. Plans are kept by id so each can be synced as its own
  // record later. Version 1 saves have only plans, and still open. Fields a function does not use are passed through.
  const emptyState = () => ({ v: STATE_VERSION, plans: {} });
  const validState = s => !!(s && s.v === STATE_VERSION && s.plans && typeof s.plans === "object");
  function readState(s) {
    return { plans: validState(s) ? Object.values(s.plans).filter(p => p && p.id && Array.isArray(p.checks) && Array.isArray(p.steps)).sort((a, b) => byText(a.startedAt, b.startedAt) || byText(a.id, b.id)) : [] };
  }
  const saved = (plans, before) => Object.assign({}, validState(before) ? before : {}, { v: STATE_VERSION, plans: Object.fromEntries(plans.map(p => [p.id, p])) });
  /** Questions kept back for checks that have not happened yet, and those in a test that is still open. */
  function heldIds(state) {
    const tests = validState(state) && state.tests ? Object.values(state.tests) : [];
    return new Set([...readState(state).plans.flatMap(p => p.checks.filter(c => !c.outcome).flatMap(c => c.ids)), ...tests.filter(t => !t.finishedAt && !t.dropped).flatMap(t => t.ids || [])]);
  }
  function planStatus(plan, asOf, config = CONFIG) {
    if (plan.result) return "closed";
    if (!plan.completedAt) return "active";
    const c = plan.checks.find(x => !x.outcome);
    if (!c) return "closed";
    const today = dayOf(asOf, config), late = dayOf(addDays(c.opensAt, config.checkLateAfterDays - config.checkAfterDays), config);
    return today < c.dueOn ? "waiting" : today > late ? "check_late" : "check_due";
  }

  /** Start a plan. The starting score is frozen now, and the check questions are held back before practice is chosen. */
  function startPlan(input) {
    const config = Object.assign({}, CONFIG, input.config || {}), state = readState(input.state), mine = examsOf(input);
    const r = recommend(input), t = r.topics.find(x => x.id === input.topicId);
    if (!t) throw new Error("Unknown topic " + input.topicId);
    if (["active", "waiting", "check_due", "check_late"].includes(t.planStatus)) throw new Error("This topic already has a plan");
    const id = "plan:" + input.topicId + ":" + input.asOf, avoid = new Set([...r.seen, ...heldIds(input.state)]);
    let check = pick(input.questions, t.id, mine, avoid, config.checkSize, id + ":check", true);
    if (check.length < config.checkSize) check = [];            // never promise a check the bank cannot supply
    check.forEach(x => avoid.add(x));
    const practice = pick(input.questions, t.id, mine, avoid, config.practiceSize, id + ":practice", false);
    const steps = [...(t.note ? ["read"] : []), ...(t.note && t.fails ? ["cards"] : []), ...(practice.length ? ["practise"] : [])];
    if (!steps.length) steps.push("review");                      // no note and no new questions: go over past mistakes
    const plan = { id, topicId: t.id, startedAt: input.asOf, updatedAt: input.asOf, examId: input.examId || [...mine][0] || null, engine: VERSION,
      before: { correct: t.correct, total: t.answered }, steps: steps.map(name => ({ name, doneAt: null })), practice,
      completedAt: null, dueOn: null, checks: check.length ? [{ n: 1, ids: check, opensAt: null, dueOn: null, outcome: null }] : [], result: null };
    return { state: saved([...state.plans, plan], input.state), plan };
  }
  function change(state, planId, asOf, f) {
    const s = readState(state), i = s.plans.findIndex(p => p.id === planId);
    if (i < 0) throw new Error("Unknown plan " + planId);
    const old = JSON.stringify(s.plans[i]), plan = f(JSON.parse(old));
    if (JSON.stringify(plan) !== old) plan.updatedAt = asOf;
    return { state: saved(s.plans.map((p, j) => (j === i ? plan : p)), state), plan };
  }
  /** Tick a step. The clock for the check starts only when every step is done. Repeating a call changes nothing. */
  function finishStep(state, planId, name, asOf, config = CONFIG) {
    return change(state, planId, asOf, plan => {
      const step = plan.steps.find(s => s.name === name);
      if (!step) throw new Error("This plan has no step called " + name);
      step.doneAt = step.doneAt || asOf;
      if (!plan.completedAt && plan.steps.every(s => s.doneAt)) {
        plan.completedAt = asOf;
        const c = plan.checks[0];
        if (c) { c.opensAt = addDays(asOf, config.checkAfterDays); c.dueOn = plan.dueOn = dayOf(c.opensAt, config); }
        else plan.result = "no_check_available";
      }
      return plan;
    });
  }
  /** The questions for a due check. Any the learner has met elsewhere are swapped for unseen ones. */
  function openCheck(input) {
    const state = readState(input.state), plan = state.plans.find(p => p.id === input.planId), c = plan && plan.checks.find(x => !x.outcome);
    if (!c) throw new Error("No open check");
    if (planStatus(plan, input.asOf, Object.assign({}, CONFIG, input.config || {})) === "waiting") throw new Error("This check opens on " + c.dueOn);
    const { seen } = selectEvidence(input.attempts || [], new Map(input.questions.map(q => [q.id, q])), input.asOf);
    const keep = c.ids.filter(id => !seen.has(id)), avoid = new Set([...seen, ...heldIds(input.state)]);
    const extra = pick(input.questions, plan.topicId, examsOf(input), avoid, c.ids.length - keep.length, plan.id + ":swap:" + c.n, true);
    return change(input.state, input.planId, input.asOf, p => { p.checks.find(x => !x.outcome).ids = [...keep, ...extra]; return p; });
  }
  /**
   * Close a check from its answers ({questionId, correct}). One result can never be called an improvement:
   *   pass (4+ of 5)      first check: "early_sign", and a second check is set for 21 days later
   *                       second check: "holding"
   *   middle (3)          "mixed": practise again
   *   fail (2 or fewer)   "still_weak": after two of these the engine asks for a different approach
   *   fewer than 5        "incomplete": no claim either way
   */
  function closeCheck(input) {
    const config = Object.assign({}, CONFIG, input.config || {}), state = readState(input.state);
    const p0 = state.plans.find(p => p.id === input.planId);
    if (!p0) throw new Error("Unknown plan " + input.planId);
    const open = p0.checks.find(c => !c.outcome);
    if (!open) return { state: saved(state.plans, input.state), plan: p0 };                      // already closed: same receipt
    const late = planStatus(p0, input.asOf, config) === "check_late";
    const answers = new Map(input.answers.filter(a => open.ids.includes(a.questionId) && typeof a.correct === "boolean").map(a => [a.questionId, a.correct]));
    const { seen } = selectEvidence(input.attempts || [], new Map(input.questions.map(q => [q.id, q])), input.asOf);
    return change(input.state, input.planId, input.asOf, plan => {
      const c = plan.checks.find(x => !x.outcome), total = answers.size, correct = [...answers.values()].filter(Boolean).length;
      const verdict = total < config.checkSize ? "incomplete" : correct >= config.passMark ? "pass" : correct <= config.failMark ? "fail" : "middle";
      c.outcome = { at: input.asOf, correct, total, late, verdict };
      if (verdict === "incomplete") plan.result = "incomplete";
      else if (verdict === "fail") plan.result = "still_weak";
      else if (verdict === "middle") plan.result = "mixed";
      else if (c.n === 2) plan.result = "holding";
      else {
        const avoid = new Set([...seen, ...heldIds(input.state), ...open.ids]);
        const ids = pick(input.questions, plan.topicId, examsOf(input), avoid, config.checkSize, plan.id + ":check2", true);
        if (ids.length < config.checkSize) plan.result = "early_sign";
        else { const opensAt = addDays(input.asOf, config.secondCheckAfterDays); plan.dueOn = dayOf(opensAt, config); plan.checks.push({ n: 2, ids, opensAt, dueOn: plan.dueOn, outcome: null }); }
      }
      return plan;
    });
  }

  // ---------- the day ----------

  /**
   * The day's plan. First, in order: due checks, plans already started, a test booked for today. Then the group of whole
   * tasks with the highest total value that fits the time left (a 0/1 knapsack, solved exactly). No task is cut short.
   * Ties go to the higher priority, then the lower id. For every 5 tasks chosen, at least one is on a topic not yet judged.
   */
  function dailyPlan(result, { minutes, booked = null, cardsDue = 0 }, config = CONFIG) {
    const must = result.actions.filter(a => a.type === "due_check" || a.type === "continue");
    if (booked) must.push(Object.assign({ type: "test", id: "test" }, booked));
    let left = minutes; const first = [], noRoom = [];
    for (const a of must) { if (a.minutes <= left) { first.push(a); left -= a.minutes; } else noRoom.push(a); }

    const rank = (a, b) => (b.priority || 0) - (a.priority || 0) || byText(a.topicId || a.type, b.topicId || b.type) || byText(a.type, b.type);
    let options = result.actions.filter(a => !must.includes(a) && a.value > 0);
    if (cardsDue > 0) options.push({ type: "flashcards", reasonCode: "CARDS_DUE", value: config.value.flashcards, priority: 0, minutes: config.minutes.flashcards });
    // Only the best few of each length and kind can ever be chosen, so the rest are dropped before the exact search.
    const kinds = new Map();
    for (const a of options) { const k = a.minutes + "|" + !!a.unjudged; if (!kinds.has(k)) kinds.set(k, []); kinds.get(k).push(a); }
    options = [...kinds.values()].flatMap(list => list.sort((a, b) => b.value - a.value || rank(a, b)).slice(0, Math.floor(left / list[0].minutes))).sort(rank);

    // best(i, room, count, probes): the highest value from options i onwards. count and probes carry the one-in-five rule.
    const canProbe = options.some(a => a.unjudged), memo = new Map(), maxCount = options.length + 1;
    function best(i, room, count, probes) {
      if (i === options.length) return !canProbe || probes >= Math.floor(count / config.probeShare) ? 0 : -Infinity;
      const key = ((i * 1441 + room) * maxCount + count) * maxCount + probes; if (memo.has(key)) return memo.get(key);
      const a = options[i], skip = best(i + 1, room, count, probes), take = a.minutes <= room ? a.value + best(i + 1, room - a.minutes, count + 1, probes + (a.unjudged ? 1 : 0)) : -Infinity;
      const v = Math.max(skip, take); memo.set(key, v); return v;
    }
    const chosen = []; let room = left, count = 0, probes = 0;
    const total = best(0, left, 0, 0);
    options.forEach((a, i) => {
      const goal = best(i, room, count, probes); if (a.minutes > room) return;
      const take = a.value + best(i + 1, room - a.minutes, count + 1, probes + (a.unjudged ? 1 : 0));
      if (take >= goal - 1e-9 && take > -Infinity) { chosen.push(a); room -= a.minutes; count++; if (a.unjudged) probes++; }   // on a tie the higher-ranked task is taken
    });
    const place = a => { const i = result.actions.indexOf(a); return i < 0 ? Infinity : i; };       // keeps an earlier topic before the one that needs it
    chosen.sort((a, b) => (place(a) === place(b) ? 0 : place(a) - place(b)));
    return { tasks: [...first, ...chosen], minutes: minutes - room, value: Math.max(0, total), noRoom, shortest: 6 };
  }

  // ---------- predictions, kept to compare the two methods ----------

  /** What each method expects before the learner answers this question: accuracy so far, and BKT with this question's options. */
  function predict(topic, question, config = CONFIG) {
    const b = topic && topic.answered ? topic.bkt : config.bkt.L0, G = question.options >= 2 ? 1 / question.options : config.bkt.G;
    return { statistics: topic && topic.answered ? topic.p : smoothed(0, 0), bkt: b * (1 - config.bkt.S) + (1 - b) * G };
  }
  /** Save predictions made before the answers. A question is recorded once: its first answer. */
  function addPredictions(state, list) {
    const old = (validState(state) && state.predictions) || [], known = new Set(old.map(p => p.q));
    const fresh = list.filter(p => typeof p.correct === "boolean" && !known.has(p.q) && known.add(p.q));
    return Object.assign({}, validState(state) ? state : emptyState(), { predictions: [...old, ...fresh].slice(-CONFIG.keepPredictions) });
  }
  /** Brier score: the average of (prediction - result) squared. Lower is better. */
  function brier(predictions) {
    const list = predictions || [], mean = key => list.length ? list.reduce((n, p) => n + (p[key] - (p.correct ? 1 : 0)) ** 2, 0) / list.length : null;
    return { count: list.length, statistics: mean("statistics"), bkt: mean("bkt") };
  }

  return Object.freeze({ VERSION, CONFIG, recommend, evidence, judge, label, range, fromTracker, fromDiagnostic, emptyState, startPlan, finishStep, openCheck, closeCheck, planStatus, plansIn: s => readState(s).plans, heldIds, dailyPlan,
    pickQuestions: (questions, topicId, examIds, avoid, n, seed) => pick(questions, topicId, new Set([].concat(examIds)), avoid, n, seed, false), predict, addPredictions, brier,
    bktStep, priority, smoothed, weak, secure, learnt, slow, old, clip, tidy, hash, byText, usable, official, canAsk, examsOf, askedCounts, straightLinks, secondsAllowed, dayOf: iso => dayOf(iso, CONFIG), addDays, daysBetween });
});
