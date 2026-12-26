/* Progress: bars, levels and the two heat maps. Rules: parishram-engine-rules.pdf, section 8.
 *
 * Every figure starts from one number for each microtopic (its credit, from the engine), so bars, levels and maps agree.
 * Past months are worked out by judging the answers up to that date again. Nothing extra is saved.
 *
 *   const m = ParishramProgress.create({ engine, subjects, questions, attempts, asOf, examIds, state, sectionals })
 *   m.overall, m.subjects, m.subjectMap(), m.topicMap(subjectId), m.levelOf(subjectId)
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ParishramProgress = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const DAY = 86400000, LEVELS = Object.freeze(["Novice", "Intermediate", "Proficient", "Master"]);
  const CONFIG = Object.freeze({
    shownFrom: 0.5,                     // a map cell needs at least half its exam weight judged
    bands: Object.freeze([[20, 0, "Weak"], [40, 1, "Weak"], [70, 2, "Shaky"], [85, 3, "Strong"], [101, 4, "Strong"]]),
    weeksForMonths: 3,                  // a learner's first 3 months are shown week by week
    overlaps: Object.freeze([[30, 50], [60, 80], [85, 95]]),       // where each level fades into the next
    changeShare: 0.6, changeDays: 2,
    proficientCover: 0.6, masterCover: 0.8, masterImportance: 0.5, masterTest: 0.75, recentTestDays: 90,
    placementSize: 15, firmAnswers: 50, pooled: 50,
    mainTest: Object.freeze({ Novice: "Chapter test", Intermediate: "Sectional test", Proficient: "Sectional or full-length test", Master: "Full-length test" }),
  });

  /** Share of each level at a strength of 0 to 100. Neighbours overlap; the shares always add up to 1. */
  function shares(strength) {
    const up = CONFIG.overlaps.map(([from, to]) => Math.min(1, Math.max(0, (strength - from) / (to - from))));
    return { Novice: 1 - up[0], Intermediate: up[0] - up[1], Proficient: up[1] - up[2], Master: up[2] };
  }
  const band = s => { const b = CONFIG.bands.find(x => s < x[0]); return { shade: b[1], word: b[2] }; };

  function create(input) {
    const E = input.engine, asOf = input.asOf, mine = E.examsOf(input), off = E.CONFIG.dayOffsetMinutes * 60000;
    const ev = E.evidence(input), asked = E.askedCounts(input.questions, mine), plans = new Map(), cache = new Map(), end = Date.parse(asOf);
    for (const p of E.plansIn(input.state)) plans.has(p.topicId) ? plans.get(p.topicId).push(p) : plans.set(p.topicId, [p]);
    const rowsOf = id => ev.byTopic.get(id) || [], upTo = (rows, at) => { let n = rows.length; while (n && Date.parse(rows[n - 1].at) > at) n--; return n; };

    /** One microtopic as it stood at a moment. */
    function judged(id, at) {
      const rows = rowsOf(id), n = upTo(rows, at), own = plans.get(id) || [], closed = own.reduce((s, p) => s + p.checks.filter(c => c.outcome && Date.parse(c.outcome.at) <= at).length, 0);
      const key = id + "|" + n + "|" + closed; let t = cache.get(key);
      if (!t) cache.set(key, t = E.judge(rows.slice(0, n), own, new Date(at).toISOString(), mine));
      return t;
    }
    const chaptersOf = s => { const names = new Map((s.chapters || []).map(c => [c.id, c.title])), out = new Map();
      for (const t of s.topics) { const id = t.ch || t.id; if (!out.has(id)) out.set(id, { id, title: t.ch ? names.get(id) : t.title, single: !t.ch, topics: [] }); out.get(id).topics.push(t); } return [...out.values()]; };
    const subjects = input.subjects.map(s => ({ id: s.id, name: s.name, chapters: chaptersOf(s) }));
    for (const s of subjects) {
      for (const c of s.chapters) c.asked = c.topics.reduce((n, t) => n + (asked.get(t.id) || 0), 0);
      s.asked = s.chapters.reduce((n, c) => n + c.asked, 0);
      s.chapters.sort((a, b) => b.asked - a.asked || E.byText(a.title, b.title));
    }
    subjects.sort((a, b) => b.asked - a.asked || E.byText(a.name, b.name));
    const examTotal = subjects.reduce((n, s) => n + s.asked, 0), most = Math.max(1, ...subjects.flatMap(s => s.chapters.flatMap(c => c.topics.map(t => asked.get(t.id) || 0))));

    /** Weights: how often the exam asks each. A chapter it has never asked gives its own microtopics equal weight. */
    const weigh = c => c.topics.map(t => [t.id, c.asked ? asked.get(t.id) || 0 : 1]);
    /** proved: the bar, 0 to 1, where a microtopic not judged counts as 0. strength: 0 to 100, from judged microtopics only. */
    function sum(pairs, at) {
      let all = 0, known = 0, got = 0;
      for (const [id, w] of pairs) { all += w; const t = judged(id, at); if (t.enough) { known += w; got += w * t.credit; } }
      return { proved: all ? got / all : 0, covered: all ? known / all : 0, strength: known ? 100 * got / known : null };
    }
    const subjectPairs = s => s.chapters.filter(c => c.asked).flatMap(weigh);

    // ---------- bars, now ----------
    for (const s of subjects) {
      for (const c of s.chapters) {
        Object.assign(c, sum(weigh(c), end));
        c.items = c.topics.map(t => { const j = judged(t.id, end), own = plans.get(t.id) || [], plan = own[own.length - 1]; return Object.assign({}, j, { id: t.id, title: t.title, asked: asked.get(t.id) || 0, label: E.label(j), planStatus: plan ? E.planStatus(plan, asOf) : null }); })
          .sort((a, b) => b.asked - a.asked || E.byText(a.id, b.id));
        c.refresh = c.items.some(t => t.rule === 5);
      }
      Object.assign(s, sum(subjectPairs(s), end)); s.share = examTotal ? s.asked / examTotal : 0;
    }
    const overall = { proved: subjects.reduce((n, s) => n + s.share * s.proved, 0), covered: subjects.reduce((n, s) => n + s.share * s.covered, 0) };
    const problems = (c, at = end) => c.topics.map(t => ({ t, j: judged(t.id, at) })).filter(x => x.j.rule === 2)
      .map(x => Object.assign({}, x.j, { id: x.t.id, title: x.t.title, asked: asked.get(x.t.id) || 0 })).sort((a, b) => b.asked - a.asked || b.need - a.need || E.byText(a.id, b.id));

    // ---------- heat maps ----------
    const local = ms => new Date(ms + off), utc = (y, m, d) => Date.UTC(y, m, d) - off;       // Indian calendar
    const times = ev.used.map(r => Date.parse(r.at));
    function columns() {
      if (!times.length) return { by: "month", list: [] };
      const first = local(Math.min(...times)), now = local(end), list = [];
      const weekly = end < utc(first.getUTCFullYear(), first.getUTCMonth() + CONFIG.weeksForMonths, first.getUTCDate());
      const name = (ms, o) => local(ms).toLocaleDateString("en-IN", Object.assign({ timeZone: "UTC" }, o));
      if (weekly) {
        const monday = Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), first.getUTCDate() - (first.getUTCDay() + 6) % 7) - off;
        for (let a = monday; a <= end; a += 7 * DAY) list.push({ from: a, to: a + 7 * DAY - 1, label: name(a, { day: "numeric", month: "short" }), long: "Week of " + name(a, { day: "numeric", month: "long", year: "numeric" }) });
      } else for (let y = first.getUTCFullYear(), m = first.getUTCMonth(); utc(y, m, 1) <= end; m++) list.push({ from: utc(y, m, 1), to: utc(y, m + 1, 1) - 1, label: name(utc(y, m, 1), { month: "short" }), year: local(utc(y, m, 1)).getUTCFullYear(), long: name(utc(y, m, 1), { month: "long", year: "numeric" }) });
      const last = list[list.length - 1]; if (last) { last.to = end; last.current = true; }
      return { by: weekly ? "week" : "month", list };
    }
    function map(rows) {
      const cols = columns();
      return { by: cols.by, columns: cols.list, rows: rows.map(row => {
        const at = row.topics.flatMap(id => rowsOf(id).map(r => Date.parse(r.at))); let before = null;
        const cells = cols.list.map(c => {
          const x = sum(row.pairs, c.to), tested = x.strength !== null && x.covered >= CONFIG.shownFrom, value = tested ? x.strength : null;
          const cell = Object.assign({ value, covered: x.covered, newAnswers: at.filter(t => t >= c.from && t <= c.to).length, change: tested && before !== null ? value - before : null }, tested ? band(Math.round(value)) : { shade: null, word: "Not tested" });
          before = value; return cell;
        });
        return { id: row.id, name: row.name, asked: row.asked, cells };
      }) };
    }
    const subjectMap = () => map(subjects.map(s => ({ id: s.id, name: s.name, asked: s.asked, topics: s.chapters.flatMap(c => c.topics.map(t => t.id)), pairs: subjectPairs(s) })));
    function topicMap(id) {
      const s = subjects.find(x => x.id === id), m = map(s.chapters.map(c => ({ id: c.id, name: c.title, asked: c.asked, topics: c.topics.map(t => t.id), pairs: weigh(c) })));
      m.problemsAt = (row, column) => problems(s.chapters.find(c => c.id === m.rows[row].id), m.columns[column].to);
      return m;
    }

    // ---------- levels ----------
    const top = x => LEVELS.reduce((a, l) => (x[l] > x[a] + 1e-9 ? l : a), LEVELS[0]);
    /** Replays the subject day by day. A level changes when the new one holds a 60% share on 2 days; only days with a wrong answer can lower it. */
    function levelOf(id) {
      const s = subjects.find(x => x.id === id), ids = s.chapters.flatMap(c => c.topics.map(t => t.id)), pairs = subjectPairs(s);
      const rows = ids.flatMap(rowsOf).sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || E.byText(a.questionId, b.questionId));
      const pooled = list => { const l = list.slice(-CONFIG.pooled); return 100 * E.clip((E.smoothed(l.filter(r => r.correct).length, l.length) - E.CONFIG.credit.from) / E.CONFIG.credit.width); };
      const byDay = new Map(); rows.forEach((r, i) => { const d = E.dayOf(r.at); if (!byDay.has(d)) byDay.set(d, { wrong: false }); const x = byDay.get(d); x.last = i; x.wrong = x.wrong || !r.correct; });
      let level = null, placed = 0, waiting = null, strength = null;
      for (const x of byDay.values()) {
        const at = Date.parse(rows[x.last].at), sofar = rows.slice(0, x.last + 1), now = sum(pairs, at);
        strength = now.strength !== null && now.covered >= CONFIG.shownFrom ? now.strength : pooled(sofar);     // until half is judged, use all answers together
        if (level === null) {
          placed = sofar.filter(r => r.source === "engine_placement").length;
          if (placed >= CONFIG.placementSize || sofar.length >= CONFIG.firmAnswers) level = Math.min(2, LEVELS.indexOf(top(shares(strength))));
          continue;
        }
        const share = shares(strength); let to = LEVELS.findIndex(l => share[l] >= CONFIG.changeShare - 1e-9);
        if (to > level) { if (to === 3 && !masterReady(s, pairs, at, now)) to = 2; if (to === 2 && now.covered < CONFIG.proficientCover) to = Math.min(to, Math.max(level, 1)); }
        if (to < 0 || (to < level && !x.wrong)) continue;                                                        // between levels, or nothing wrong today
        if (to === level) { waiting = null; continue; }
        waiting = waiting && waiting.to === to ? { to, days: waiting.days + 1 } : { to, days: 1 };
        if (waiting.days >= CONFIG.changeDays) { level = to; waiting = null; }
      }
      return { level: level === null ? null : LEVELS[level], provisional: rows.length < CONFIG.firmAnswers, answers: rows.length, strength, shares: strength === null ? null : shares(strength), mainTest: level === null ? null : CONFIG.mainTest[LEVELS[level]] };
    }
    function masterReady(s, pairs, at, now) {
      if (now.covered < CONFIG.masterCover) return false;
      if (pairs.some(([id, w]) => w / most >= CONFIG.masterImportance && judged(id, at).rule === 2)) return false;
      const passed = pairs.some(([id]) => (plans.get(id) || []).some(p => p.checks.some(c => c.n === 2 && c.outcome && c.outcome.verdict === "pass" && Date.parse(c.outcome.at) <= at)));
      return passed && (input.sectionals || []).some(t => t.subject === s.id && t.share >= CONFIG.masterTest && t.at <= at && at - t.at <= CONFIG.recentTestDays * DAY);
    }

    return { overall, subjects, problems, subjectMap, topicMap, levelOf, columns, counted: ev.used.length };
  }
  return Object.freeze({ CONFIG, LEVELS, create, shares, band });
});
