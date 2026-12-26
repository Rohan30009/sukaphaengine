// The Next step page. Rules live in parishram-engine.js and the files beside it; this file draws the screen and saves progress.
(function () {
  "use strict";
  const E = window.ParishramEngine, Pick = window.ParishramPicker, T = window.ParishramTests, M = window.ParishramProgress, P = window.ParishramPage;
  const { el, count, day, now, btn, link, get } = P;
  const $ = id => document.getElementById(id), out = $("out"), title = $("title");
  let map, snap, result, model;                       // read fresh by refresh()
  const exam = () => Number($("exam").value), papers = () => P.EXAMS[exam()][1];
  const input = extra => ({ questions: snap.questions, topics: snap.topics, examIds: snap.examIds, attempts: snap.attempts, asOf: snap.asOf, state: snap.state, ...extra });
  function refresh() {
    snap = P.snapshot(exam()); model = null;
    const subject = $("subject").value, focus = subject ? snap.subjects.find(s => s.id === subject).topics.map(t => t.id) : null;
    result = E.recommend(input({ focus })); return result;
  }
  const progress = () => (model = model || P.progress(snap));
  const topicOf = id => result.topics.find(t => t.id === id), infoOf = id => map.topics.get(id);
  const seenSet = () => new Set(result.seen), heldSet = () => E.heldIds(snap.state);
  const mins = s => (s < 5400 ? Math.round(s / 60) + " minutes" : (Math.round(s / 360) / 10) + " hours"), whole = n => Math.round(n);

  // ---------- questions ----------
  async function loadQuestions(ids) {
    return Promise.all(ids.map(async id => {
      const info = map.byId.get(id); let q;
      if (!info.file.includes("/")) {
        const x = (await get("content/app/" + info.file + ".json")).find(y => y.id === id);
        q = { stem: x.stem, options: Object.entries(x.options).filter(o => o[1]), answer: x.answer, solution: x.expl, from: x.exam };
      } else {
        const [pack, paper] = info.file.split("/"), base = "content/packs/" + pack + "/papers/" + paper + "/";
        const [qs, key, stim] = await Promise.all(["questions", "key", "stimuli"].map(n => get(base + n + ".json")));
        const x = qs.find(y => y.id === id), k = key.find(y => y.id === id), s = stim.find(y => y.id === x.stimulusId);
        q = { ...k, stem: x.stem, blocks: [...(s ? s.blocks : []), ...(x.blocks || [])], options: x.options.map(o => [o.key, o.text]), from: map.packTitles.get(pack), maths: true };
      }
      if (!q || !q.answer || !q.options.some(o => o[0] === q.answer)) throw new Error("Question " + id + " has no usable answer");
      return { id, official: info.official, options4: info.options, topicId: info.module, noTime: !!info.stimulus, allowed: E.secondsAllowed(info.examId, info.subject, new Set(P.EXAMS[P.prefs().exam][1])), ...q };
    }));
  }
  const plain = document.createElement("textarea");
  const decode = s => { s = String(s == null ? "" : s); if (!/&(?:#\d+|#x[\da-f]+|[a-z]+);/i.test(s)) return s; plain.innerHTML = s.replace(/</g, "&lt;"); return plain.value; };
  /** Text with ^ and _ drawn raised and lowered, for the maths papers only. */
  function maths(s) {
    const parts = []; let buf = "";
    for (let i = 0; i < s.length; i++) {
      if ((s[i] === "^" || s[i] === "_") && i) {
        let body = "", end = i;
        if (s[i + 1] === "(") { let d = 0; for (let j = i + 1; j < s.length; j++) { if (s[j] === "(") d++; else if (s[j] === ")" && !--d) { body = s.slice(i + 2, j); end = j; break; } } }
        else { const m = /^[−-]?(\d+|[A-Za-z]{1,2}(?![A-Za-z])|[A-Za-zα-ω])/.exec(s.slice(i + 1)); if (m) { body = m[0]; end = i + m[0].length; } }
        if (body) { parts.push(buf, el(s[i] === "^" ? "sup" : "sub", {}, maths(body))); buf = ""; i = end; continue; }
      }
      buf += s[i];
    }
    return [...parts, buf];
  }
  const words = (q, s) => q.maths ? maths(decode(s)) : [decode(s)];
  const block = (q, b) => b.type === "table" ? el("div", { className: "scroll" }, el("table", {}, el("thead", {}, el("tr", {}, b.head.map(h => el("th", {}, words(q, h))))), el("tbody", {}, b.rows.map(r => el("tr", {}, r.map(c => el("td", {}, words(q, c)))))))) : el("p", { className: "stem" }, words(q, b.text));

  const show = (heading, ...kids) => { title.textContent = heading; $("pick").hidden = heading !== "Next step"; out.replaceChildren(...kids.flat(9).filter(Boolean)); };
  const focusTop = () => { window.scrollTo(0, 0); title.focus(); };
  const problem = e => { console.error(e); stopWatch(); show("Next step", el("p", { role: "alert" }, "This could not be loaded or saved. Your earlier answers are not affected. Check your connection and try again."), el("div", { className: "acts" }, btn("Try again", () => home(), true))); };
  const guard = f => async (...a) => { try { await f(...a); } catch (e) { problem(e); } };
  const back = () => { stopWatch(); home(); focusTop(); };

  // Seconds this question has been on screen. Time while the tab is hidden is not counted.
  let since = null, spent = 0, ticking = null;
  const lap = () => { if (since !== null) { spent += performance.now() - since; since = null; } };
  const startWatch = () => { spent = 0; since = document.hidden ? null : performance.now(); };
  const readWatch = () => (spent + (since === null ? 0 : performance.now() - since)) / 1000;
  const stopWatch = () => { lap(); clearInterval(ticking); ticking = null; };
  let watching = false;
  document.addEventListener("visibilitychange", () => { if (!watching) return; if (document.hidden) lap(); else if (since === null) since = performance.now(); });

  /**
   * kind "practice" shows help and the answer after each question. "closed" (checks and placement) shows nothing until
   * every question is answered, and saves only then, so a half-finished check can be started again with the same questions.
   */
  function run(heading, questions, { kind = "practice", source, timed = false, finish, leave = back }) {
    const closed = kind === "closed", rows = []; let i = 0;
    const before = closed ? questions.map(q => E.predict(topicOf(q.topicId), { options: q.options4 })) : null;     // expectations are fixed before any answer
    function expected(q) {                                                                                           // practice: from the answers up to this one
      const s = E.evidence(input({ attempts: P.snapshot(exam()).attempts, asOf: now() })).byTopic.get(q.topicId) || [];
      return E.predict(E.judge(s, E.plansIn(snap.state).filter(p => p.topicId === q.topicId), now(), new Set(snap.examIds)), { options: q.options4 });
    }
    function draw() {
      const q = questions[i], guess = closed ? before[i] : expected(q); let helped = false, over = false, picked = null;
      const help = el("div"), after = el("div", { role: "status" }), nextBtn = btn(i + 1 < questions.length ? "Next question" : closed ? "Finish" : "Finish", guard(next), true);
      nextBtn.disabled = true;
      const opts = q.options.map(([k, t]) => { const b = el("button", { type: "button", className: "opt", onclick: guard(() => choose(k)) }, el("b", {}, k), el("span", {}, words(q, t))); b.dataset.k = k; b.setAttribute("aria-pressed", "false"); return b; });
      const open = (name, body) => btn(name, ev => { if (!over) helped = true; ev.target.remove(); help.append(el("div", { className: "help" }, el("strong", {}, name), "\n", body)); });
      const aids = !closed && !timed && q.maths ? el("div", { className: "acts" }, q.hint && open("Give me a hint", words(q, q.hint)), q.guide && q.guide.length > 0 && open("Guide me", q.guide.flatMap((g, n) => [(n ? "\n" : "") + (n + 1) + ". ", ...words(q, g)]))) : null;
      const clock = timed && q.allowed ? el("p", { className: "clock" }) : null;
      function choose(k) {
        if (over) return; picked = k; nextBtn.disabled = false;
        opts.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === k)));
        if (closed) return;
        over = true; stopWatch(); watching = false;
        const right = k === q.answer, sec = Math.max(1, whole(readWatch()));
        P.saveAnswer(q.id, k, right, source + (helped ? "_help" : ""), sec);
        if (!helped) P.saveState(E.addPredictions(P.readState(), [{ q: q.id, at: now(), topic: q.topicId, ...guess, correct: right }]));
        rows.push({ q, picked: k, correct: right, sec });
        opts.forEach(b => { b.disabled = true; if (b.dataset.k === q.answer) b.classList.add("right"); else if (b.dataset.k === k) b.classList.add("wrong"); });
        after.append(el("p", {}, el("strong", {}, right ? "Correct." : "Not correct. The answer is " + q.answer + "."), timed && q.allowed ? " " + count(sec, "second") + ". The paper allows " + q.allowed + "." : "", q.official ? "" : " This answer is not from an official key."), ...worked(q));
      }
      async function next() {
        if (closed) { stopWatch(); rows.push({ q, picked, correct: picked === q.answer, sec: Math.max(1, whole(readWatch())), guess }); }
        if (++i < questions.length) { draw(); focusTop(); } else { watching = false; stopWatch(); await finish(rows); }
      }
      show(heading, el("p", { className: "mute" }, "Question " + (i + 1) + " of " + questions.length + " · " + q.from), clock, (q.blocks || []).map(b => block(q, b)), el("p", { className: "stem" }, words(q, q.stem)), opts, aids, help, after,
        el("div", { className: "acts" }, nextBtn, btn(closed ? "Leave without saving" : "Stop here", () => { watching = false; leave(); })));
      startWatch(); watching = true;
      if (clock) { const tick = () => { clock.textContent = whole(readWatch()) + " of " + q.allowed + " seconds"; }; tick(); clearInterval(ticking); ticking = setInterval(tick, 500); }
    }
    draw(); focusTop();
  }
  const worked = q => [["", q.solution], ["Exam shortcut", q.shortcut], ["Common mistake", q.mistake]].filter(x => x[1]).map(([h, t]) => el("div", { className: "help" }, h && el("strong", {}, h), h && "\n", words(q, t)));
  const answersList = rows => rows.map((r, n) => el("details", {}, el("summary", {}, "Question " + (n + 1) + ": " + (r.correct ? "correct" : "not correct")), (r.q.blocks || []).map(b => block(r.q, b)), el("p", { className: "stem" }, words(r.q, r.q.stem)),
    el("p", {}, "You chose " + r.picked + ": ", words(r.q, r.q.options.find(o => o[0] === r.picked)[1])), !r.correct && el("p", {}, "Answer " + r.q.answer + ": ", words(r.q, r.q.options.find(o => o[0] === r.q.answer)[1])),
    !r.q.official && el("p", { className: "mute" }, "This answer is not from an official key."), worked(r.q)));
  function saveClosed(rows, source, state) {
    rows.forEach(r => P.saveAnswer(r.q.id, r.picked, r.correct, source, r.sec));
    P.saveState(E.addPredictions(state || P.readState(), rows.map(r => ({ q: r.q.id, at: now(), topic: r.q.topicId, ...r.guess, correct: r.correct }))));
  }

  // ---------- plans, checks and short sets ----------
  const start = guard(topicId => { refresh(); P.saveState(E.startPlan(input({ topicId, focus: null })).state); back(); });
  const finish = guard((plan, step) => { P.saveState(E.finishStep(P.readState(), plan.id, step, now()).state); home(); });
  const practise = guard(async (plan, name) => {
    const done = new Set(snap.attempts.filter(a => a.at >= plan.startedAt).map(a => a.questionId)), left = plan.practice.filter(id => !done.has(id) && map.byId.has(id));
    if (!left.length) return finish(plan, "practise");
    run("Practise: " + name, await loadQuestions(left), { source: "engine_practice", finish: async () => { await finish(plan, "practise"); focusTop(); } });
  });
  const attempt = guard(async (t, type) => {
    refresh(); const n = type === "settle" ? t.settle.left : E.CONFIG.practiceSize, avoid = new Set([...result.seen, ...heldSet()]);
    const ids = E.pickQuestions(snap.questions, t.id, snap.examIds, avoid, n, type + ":" + P.today());
    if (!ids.length) return back();
    run((type === "timed" ? "Timed practice: " : "") + t.title, await loadQuestions(ids), { source: type === "timed" ? "engine_timed" : "engine_practice", timed: type === "timed", finish: back });
  });
  const takeCheck = guard(async (plan, name) => {
    refresh(); const o = E.openCheck(input({ planId: plan.id })); P.saveState(o.state); snap.state = o.state;
    const ids = o.plan.checks.find(c => !c.outcome).ids;
    run("Check: " + name, await loadQuestions(ids), { kind: "closed", finish: async rows => {
      const closed = E.closeCheck(input({ state: P.readState(), asOf: now(), planId: plan.id, answers: rows.map(r => ({ questionId: r.q.id, correct: r.correct })) }));
      saveClosed(rows, "engine_check", closed.state);
      show("Check result: " + name, el("p", {}, el("strong", {}, rows.filter(r => r.correct).length + " of " + rows.length + " correct. "), verdict(closed.plan)), answersList(rows), el("div", { className: "acts" }, btn("Back to Next step", back, true)));
      focusTop();
    } });
  });
  function verdict(p) {
    const second = p.checks.find(c => c.n === 2 && !c.outcome);
    if (second) return "This is an early sign that the work is holding. The second check, on " + day(second.dueOn) + ", will tell you more.";
    return { early_sign: "This is an early sign that the work is holding. There are not enough new questions for a second check.", holding: "You passed both checks, so this topic is holding.",
      mixed: "The result is mixed. More practice will help before you rely on this topic.", still_weak: "This topic still needs work.", incomplete: "Too few answers to say anything.", no_check_available: "Finished. There were not enough new questions to check it later." }[p.result] || "";
  }
  const placement = guard(async id => {
    refresh(); const s = snap.subjects.find(x => x.id === id), size = M.CONFIG.placementSize; if (!s) return back();
    const topics = result.topics.filter(t => s.topics.some(x => x.id === t.id) && t.askedInExam > 0), facts = Pick.topicFacts(topics), counts = Pick.shareOut(size, topics.map(t => t.askedInExam));
    const set = Pick.build({ questions: snap.questions, size, seed: "placement:" + id + ":" + P.today(), exams: snap.examIds, seen: seenSet(), held: heldSet(), topics: facts, topicCounts: topics.map((t, i) => [t.id, counts[i]]).filter(x => x[1]) });
    if (!set.full) return show("Placement: " + s.name, el("p", {}, "This needs " + size + " new questions, and only " + set.got + " are left in this subject. Your level will be set once you have answered " + M.CONFIG.firmAnswers + " questions."), el("div", { className: "acts" }, btn("Back to Next step", back, true)));
    show("Placement: " + s.name, el("p", {}, size + " questions spread across the subject. You see the answers at the end. The result is provisional until you have answered " + M.CONFIG.firmAnswers + " questions."), el("div", { className: "acts" },
      btn("Start", guard(async () => run("Placement: " + s.name, await loadQuestions(set.ids), { kind: "closed", finish: async rows => {
        saveClosed(rows, "engine_placement"); refresh(); const l = progress().levelOf(id);
        show("Placement: " + s.name, el("p", {}, el("strong", {}, rows.filter(r => r.correct).length + " of " + rows.length + " correct. "), l.level ? "Your starting level is " + l.level + " (provisional)." : ""), answersList(rows), el("div", { className: "acts" }, link("See your progress", "progress.html", true), btn("Back to Next step", back)));
        focusTop();
      } })), true), btn("Not now", back)));
    focusTop();
  });

  // ---------- tests ----------
  const NAMES = { mixed: "Mixed set", sectional: "Sectional test", chapter: "Chapter test", full: "Full-length test" };
  const markOf = spec => (spec.marking === "raw" ? "One mark for each right answer. This exam's marking is not confirmed." : "Marking: +" + Math.round(spec.right * 100) / 100 + " and −" + Math.round(spec.wrong * 100) / 100 + ", not yet checked against the official notice.");
  /** Original papers the learner has not sat. The reserved ones are kept for the last 60 days. */
  function originals() {
    const list = map.papers.filter(p => papers().includes(p.examId) && !snap.sat.has(p.id)), close = left() !== null && left() >= 0 && left() <= T.CONFIG.fullWithinDays;
    return list.sort((a, b) => (!!a.reserved === !!b.reserved ? b.year - a.year : (close ? -1 : 1) * (a.reserved ? 1 : -1)));
  }
  const examDate = () => P.prefs().dates[P.EXAMS[exam()][0]] || "", left = () => (examDate() ? Math.round((Date.parse(examDate()) - Date.parse(P.today())) / 864e5) : null);
  const buildable = () => papers().filter(id => T.CONFIG.papers[id].full);
  /** Which paper a full test should be: the one tested longest ago. */
  function fullChoice() {
    const last = id => { const t = snap.done.find(x => x.kind === "full" && x.examId === id); return t ? t.at : 0; }, all = [...new Set([...buildable(), ...originals().map(p => p.examId)])].sort((a, b) => last(a) - last(b) || papers().indexOf(a) - papers().indexOf(b));
    const id = all[0]; if (!id) return null;
    return T.CONFIG.papers[id].full ? { examId: id } : { paper: originals().find(p => p.examId === id) };
  }
  const nameTest = c => { const s = c.subject && map.subjects.find(x => x.id === c.subject); return c.kind === "mixed" ? (s ? s.name + ": mixed set of 25" : "Mixed set of 25") : c.kind === "sectional" ? s.name + ": sectional test" : c.kind === "chapter" ? c.chapterTitle + ": chapter test"
    : c.paper ? c.paper.title : P.nameOf(exam()) + " full-length test" + (papers().length > 1 && c.examId ? " (" + T.CONFIG.papers[c.examId].full.name + ")" : ""); };
  const sizeOf = c => (c.kind === "mixed" ? "25 questions, about 30 minutes, with answers as you go" : c.kind === "full" ? (c.paper ? c.paper.n + " questions, " + mins(c.paper.sec) : T.CONFIG.papers[c.examId].full.size + " questions, " + mins(T.CONFIG.papers[c.examId].full.sec)) : "25 questions, 30 minutes");
  const minutesOf = c => (c.kind === "full" ? Math.round((c.paper ? c.paper.sec : T.CONFIG.papers[c.examId].full.sec) / 60) : 30);
  const running = () => P.running();
  const unfinished = () => { const t = running(); return t && el("section", { className: "next" }, el("h2", {}, "You have an unfinished test"), el("p", {}, (t.title || "Mock test") + ": " + Object.keys(t.answers).length + " of " + t.questionIds.length + " answered. The clock keeps running."), el("div", { className: "acts" }, link("Open the test", "app/index.html#/solve?open=1", true))); };

  /** Save the test where the app's runner looks, then open it. An unfinished test is never replaced. */
  function launch(record, spec, extra) {
    if (running()) return back();
    record.startedAt = Date.now(); record.id = "test-" + record.startedAt;
    SukaphaStore.setItem(P.RUNNING, JSON.stringify({ ...T.forRunner(record, spec), ...extra }));
    P.change(s => { const { booked, ...rest } = s; return { ...rest, tests: { ...s.tests, [record.id]: record } }; });
    location.href = "app/index.html#/solve?open=1";
  }
  const openTest = guard(async choice => {
    refresh(); const name = nameTest(choice), cancel = btn("Back", back);
    if (running()) { show(name, unfinished(), el("div", { className: "acts" }, cancel)); return focusTop(); }
    if (choice.kind === "mixed") return openMixed(choice);
    if (choice.paper) return openPaper(choice.paper);
    const examId = choice.examId || T.paperFor(papers(), choice.subject), spec = T.CONFIG.papers[examId];
    const set = T.build({ kind: choice.kind, examId, subjects: snap.subjects, questions: snap.questions, topics: result.topics, seen: seenSet(), held: heldSet(), sat: snap.sat, seed: choice.kind + ":" + (choice.chapter || choice.subject || examId) + ":" + now(), subject: choice.subject, chapter: choice.chapter });
    if (!set.got || !set.ok) { show(name, el("p", {}, "There are no new questions left for this test. Try an original paper or another subject."), el("div", { className: "acts" }, cancel)); return focusTop(); }
    const expected = set.ids.map(id => { const q = map.byId.get(id), x = E.predict(topicOf(q.module), q); return [Math.round(x.statistics * 1e4) / 1e4, Math.round(x.bkt * 1e4) / 1e4]; });
    show(name, set.notes.map(n => el("p", { className: "note" }, n + " You can take this shorter version.")), el("p", {}, el("strong", {}, count(set.got, "question") + ", " + mins(set.sec) + ". "), markOf(spec)),
      el("p", {}, "The questions follow what the exam asks, not your weak topics, so your scores can be compared. You see no hints or answers until you submit. The clock keeps running if you leave."),
      el("div", { className: "acts" }, btn("Start the test", guard(() => launch({ kind: choice.kind, subject: choice.subject || null, chapter: choice.chapter || null, examId, title: name, ids: [...set.ids], sec: set.sec, expected }, spec)), true), cancel));
    focusTop();
  });
  const openPaper = guard(async p => {
    const seen = seenSet(); let ids = null, extra = null;
    if (p.path) { const x = await get(p.path); ids = x.questions.map(q => q.questionId); extra = { mode: x.mode || "apsc_mode", marking: "paper", pool: "original_paper", paperId: p.id, title: p.title }; }
    else ids = (await get("content/packs/" + p.pack + "/papers/" + p.id + "/questions.json")).map(q => q.id);
    const met = ids.filter(id => seen.has(id)).length;
    show(p.title, el("p", {}, el("strong", {}, p.n + " questions, " + mins(p.sec) + ". "), "This is an original past paper."), met > 0 && el("p", { className: "note" }, "You have already met " + met + " of these questions, so your score may be a little high. Only new ones count towards your topics."),
      el("p", {}, "You see no hints or answers until you submit."), el("div", { className: "acts" }, btn("Start the paper", guard(() => {
        const record = { kind: "full", subject: null, examId: p.examId, title: p.title, paperId: p.id, ids, sec: p.sec };
        if (p.path) return launch(record, { mode: extra.mode, marking: "paper" }, extra);
        record.startedAt = Date.now(); record.id = "test-" + record.startedAt; record.pack = p.pack;
        P.change(s => { const { booked, ...rest } = s; return { ...rest, tests: { ...s.tests, [record.id]: record } }; }); location.href = "app/index.html#/exam/" + p.pack + "/" + p.id;
      }), true), btn("Back", back)));
    focusTop();
  });
  const openMixed = guard(async choice => {
    const open = Object.values(snap.state.tests || {}).find(t => t.kind === "mixed" && !t.finishedAt && !t.dropped && t.exam === exam() && (t.subject || null) === (choice.subject || null));
    let t = open;
    if (!t) {
      const topics = result.topics.filter(x => !choice.subject || infoOf(x.id).subjectId === choice.subject), level = choice.subject ? progress().levelOf(choice.subject) : null;
      const roles = level && level.level ? Pick.levelMix(topics, level.shares) : Pick.mixed(topics);
      const set = Pick.build({ questions: snap.questions, size: 25, seed: "mixed:" + now(), exams: snap.examIds, seen: seenSet(), held: heldSet(), topics: Pick.topicFacts(topics.filter(x => x.askedInExam > 0)), roles });
      if (!set.got || !set.ok) { show("Mixed set", el("p", {}, "There are no new questions left for a mixed set here."), el("div", { className: "acts" }, btn("Back", back))); return focusTop(); }
      const at = Date.now(); t = { id: "test-" + at, startedAt: at, kind: "mixed", exam: exam(), subject: choice.subject || null, title: nameTest(choice), ids: [...set.ids], notes: set.notes, roles: set.roles };
      P.change(s => { const next = { ...s, tests: { ...s.tests, [t.id]: t } }; if (s.booked && s.booked.kind === "mixed") delete next.booked; return next; });
    }
    const answered = new Set(snap.attempts.filter(a => Date.parse(a.at) >= t.startedAt).map(a => a.questionId)), left = t.ids.filter(id => !answered.has(id));
    const end = () => { P.change(s => ({ ...s, tests: { ...s.tests, [t.id]: { ...t, finishedAt: now() } } })); back(); };
    if (!left.length) return end();
    const PARTS = { weak: "weak topics", earlier: "topics they depend on", recent: "recently revised", strong: "strong topics", unjudged: "not yet judged", mixed: "mixed", subject: "across the subject", older: "rechecking older topics", extra: "other topics" };
    show(t.title, (t.notes || []).map(n => el("p", { className: "note" }, n + " You can take this shorter set.")), el("p", {}, open ? left.length + " of " + t.ids.length + " questions left. " : count(t.ids.length, "question") + ", about " + Math.ceil(t.ids.length * 1.2) + " minutes. ", "You see the answer after each one."),
      el("p", { className: "mute" }, "What is in it: " + Object.entries(t.roles).map(([k, n]) => n + " " + PARTS[k]).join(", ") + "."), el("div", { className: "acts" }, btn(open ? "Carry on" : "Start", guard(async () => run(t.title, await loadQuestions(left), { source: "engine_mixed", finish: end })), true), btn("Back", back)));
    focusTop();
  });

  // ---------- the main screen ----------
  const HEAD = { revise: "Work on: ", try: "Try some questions: ", settle: "Answer a few more: ", timed: "Timed practice: ", recheck: "Refresh: ", continue: "Finish your plan: ", due_check: "Check is due: " };
  function reason(a, t) {
    const name = snap.exam, asked = t.askedInExam ? " " + name + " has asked " + count(t.askedInExam, "question") + " on it in the papers we hold." : "";
    if (a.reasonCode === "CHANGE_APPROACH") return "Two plans have not worked here, so change the method. Read the basics slowly, or ask a teacher about the part that is not clear, before you practise again.";
    if (a.type === "revise") return "You got " + t.correct + " of " + t.answered + " right on the first try" + (t.answered < E.CONFIG.firmQuestions ? ", so this may need work." : ".") + (t.blocks.length ? " " + t.blocks.map(id => infoOf(id).title).join(" and ") + (t.blocks.length === 1 ? " builds" : " build") + " on this topic, so it comes first." : asked);
    if (a.type === "settle") return "Your overall score and your recent answers point in different directions here. " + count(t.settle.left, "new question") + " will settle it.";
    if (a.type === "timed") return "You get these right, but you take longer than the paper allows. Practise against the clock.";
    if (a.type === "recheck") return "You did well here, but your last answer was " + count(t.ageDays, "day") + " ago.";
    if (a.type === "due_check") return "Five new questions will show whether your work on this topic has held." + (a.reasonCode === "CHECK_LATE" ? " It is later than planned, which is fine." : "");
    if (a.type === "continue") return "Your check is set for 7 days after you finish every step.";
    if (a.reasonCode === "PROBE_EARLIER_TOPIC") return "A weak topic builds on this one, and you have not shown yet how well you know it.";
    return t.answered ? "You have answered " + count(t.answered, "question") + (t.days < 2 && t.answered >= E.CONFIG.minQuestions ? " on one day. Answers on a second day are needed to judge it." : ", which is too few to judge.") + asked : "You have not tried this topic yet." + asked;
  }
  function steps(plan, t) {
    const text = { read: "Read the recall note", cards: "Study its flashcards", practise: "Answer " + count(plan.practice.length, "new question"), review: "Go over your past mistakes on this topic" };
    const href = { read: "app/index.html#/revision?module=" + t.id, cards: "app/index.html#/flashcards?module=" + t.id, review: "app/index.html#/revision" };
    const first = plan.steps.find(s => !s.doneAt);
    return el("ol", {}, plan.steps.map(s => el("li", { className: "step" }, el("span", {}, text[s.name]), s.doneAt ? el("span", { className: "mute" }, "Done") :
      el("div", { className: "acts" }, s.name === "practise" ? btn("Start", () => practise(plan, t.title), s === first) : [link("Open", href[s.name], s === first), btn("Mark as done", () => finish(plan, s.name))]))));
  }
  function cardsDue() { try { return window.FlashcardScheduler.getStats().dueToday; } catch (e) { return 0; } }

  function testResult() {
    const t = snap.done.find(x => x.kind !== "mixed" && x.reviewedAt === null && x.ids); if (!t || !t.own) return null;
    const reviewed = () => P.change(s => ({ ...s, tests: { ...s.tests, [t.own]: { ...s.tests[t.own], reviewedAt: now() } } }));
    const by = new Map(), right = new Map(snap.attempts.map(a => [a.questionId + "|" + a.at, a.correct])), at = new Date(t.at).toISOString(), chapters = new Map(map.subjects.flatMap(s => (s.chapters || []).map(c => [c.id, c.title]))), ch = new Map(map.subjects.flatMap(s => s.topics.map(x => [x.id, x.ch])));
    for (const id of t.ids) { const q = map.byId.get(id); if (!q) continue; const c = ch.get(q.module), name = t.kind === "full" ? infoOf(q.module).subject : chapters.get(c) || infoOf(q.module).title, x = by.get(name) || { right: 0, total: 0 }; x.total++; if (right.get(id + "|" + at) === true) x.right++; by.set(name, x); }
    const mine = new Set(t.ids.map(id => (map.byId.get(id) || {}).module)), weak = result.actions.filter(a => a.type === "revise" && mine.has(a.topicId)).slice(0, 3);
    return el("section", { className: "next" }, el("h2", {}, "Your result: " + t.title), el("p", {}, el("strong", {}, t.right + " of " + t.total + " right. "), "Score " + t.score + ". " + (t.usedSec ? "You used " + mins(Math.max(60, t.usedSec)) + "." : "")),
      el("details", {}, el("summary", {}, t.kind === "full" ? "By subject" : "By topic"), el("div", { className: "scroll" }, el("table", {}, el("tbody", {}, [...by].sort((a, b) => a[1].right / a[1].total - b[1].right / b[1].total || b[1].total - a[1].total).map(([n, x]) => el("tr", {}, el("td", {}, n), el("td", { className: "n" }, x.right + " of " + x.total))))))),
      el("p", {}, "Go over your wrong answers first. Your topics have already been updated."),
      el("div", { className: "acts" }, el("a", { className: "btn main", href: t.results, onclick: reviewed }, "Review wrong answers"), btn("I have reviewed it", () => { reviewed(); home(); })),
      weak.length > 0 && [el("h2", { style: "margin-top:24px;font-size:18px" }, "Then work on"), el("ol", {}, weak.map(a => el("li", { className: "step" }, el("span", {}, a.title), btn("Start this plan", () => start(a.topicId)))))]);
  }

  function testSection() {
    const m = progress(), cover = m.subjects.map(s => ({ id: s.id, name: s.name, share: s.share, covered: s.covered, level: m.levelOf(s.id).level, chapters: s.chapters, noTest: T.CONFIG.papers[T.paperFor(papers(), s.id)].noSectional || false }));
    const full = fullChoice(), sectionals = cover.filter(s => !s.noTest), daysLeft = left(), booked = snap.state.booked && snap.state.booked.exam === exam() ? snap.state.booked : null;
    const s = T.suggest({ asOf: snap.asOf, daysLeft, coverage: cover, overallCovered: m.overall.covered, done: snap.done, canFull: !!full, canSectional: sectionals.length > 0, canMixed: result.judged > 0 });
    const next = s.kind === "full" ? { kind: "full", ...full } : s.kind ? { kind: s.kind, subject: s.subject || null, chapter: s.chapter, chapterTitle: s.chapterTitle } : null;
    const why = { EXAM_NEAR: "Your exam is " + count(daysLeft, "day") + " away, so practise the whole paper.", ENOUGH_JUDGED: "You have shown where you stand on " + whole(m.overall.covered * 100) + "% of the paper, which is enough for a full test.", WEEKLY: "One mixed set a week keeps weak, recent and strong topics in play.",
      SUBJECT_READY: s.subject ? "You have been judged on " + whole(cover.find(x => x.id === s.subject).covered * 100) + "% of what the exam asks in this subject." : "", NOVICE: "At your level, one chapter at a time is the best test." }[s.reason];
    const save = (c, on) => { P.change(x => ({ ...x, booked: { ...c, exam: exam(), on, minutes: minutesOf(c), title: nameTest(c) } })); home(); };
    const book = c => { const d = el("input", { type: "date", min: P.today(), value: P.today() }); return el("div", { className: "book" }, el("label", {}, "Or choose a day", d), btn("Save the day", () => { if (d.value >= P.today()) save(c, d.value); })); };
    const parts = [el("h2", {}, "Next test")];
    if (booked) parts.push(el("p", {}, el("strong", {}, booked.title), ", planned for " + day(booked.on) + "."), el("div", { className: "acts" }, btn("Start it now", () => openTest(booked)), btn("Remove from plan", () => { P.change(x => { const { booked: b, ...rest } = x; return rest; }); home(); })));
    else if (next) parts.push(el("p", {}, el("strong", {}, nameTest(next)), ". " + sizeOf(next) + "."), el("p", {}, why), el("div", { className: "acts" }, btn("Start now", () => openTest(next))), book(next));
    else parts.push(el("p", {}, daysLeft !== null && daysLeft >= 0 && daysLeft <= 7 ? "No more tests this week. Keep to checks, refreshers and flashcards." : result.judged ? "You are up to date with tests. The next one will be suggested here." : "Tests are suggested once a few topics have been judged. You can still start one below."));
    if (T.mayShowScore(snap.done.filter(t => t.kind === "full" && papers().includes(t.examId)).length, m.overall.covered)) for (const id of buildable()) {
      const spec = T.CONFIG.papers[id], inPaper = result.topics.filter(t => t.askedInExam > 0 && (infoOf(t.id).subjectId === "mathematics") === /maths$/.test(id)), all = inPaper.reduce((n, t) => n + t.askedInExam, 0);
      const x = T.expectedScore(inPaper.map(t => [spec.full.size * t.askedInExam / all, E.predict(t, { options: 4 }).bkt]), spec.right, spec.wrong);
      parts.push(el("p", {}, "Estimated score in " + spec.full.name + " today: about " + whole(x.marks) + " of " + whole(x.max) + ". Luck alone could move it between " + whole(x.low) + " and " + whole(x.high) + ". This is a model estimate, not a forecast."));
    }
    const row = (c, note) => el("li", { className: "step" }, el("span", {}, nameTest(c), el("span", { className: "mute" }, " · " + sizeOf(c)), note ? el("div", { className: "mute" }, note) : ""), btn("Open", () => openTest(c)));
    const old = originals();
    parts.push(el("details", {}, el("summary", {}, "Choose another test"), el("ol", {}, row({ kind: "mixed", subject: $("subject").value || null }), sectionals.filter(x => !$("subject").value || x.id === $("subject").value).map(x => row({ kind: "sectional", subject: x.id })), buildable().map(id => row({ kind: "full", examId: id })),
      [...old.filter(p => p.reserved), ...old.filter(p => !p.reserved).slice(0, 4)].map(p => row({ kind: "full", paper: p }, p.reserved ? "Kept out of your practice until you sit it" : "Original paper"))),
      papers().includes("upsc-nda-gat") || papers().includes("upsc-cds-gk") ? el("p", { className: "mute" }, "We do not have English questions for this exam yet, so that part cannot be tested.") : null));
    if (s.beat.focus) parts.push(el("p", { className: "mute" }, "Main focus for now: " + s.beat.focus.toLowerCase() + "." + (examDate() ? "" : " Add your exam date above to fit the tests around it.")));
    return el("section", {}, parts);
  }

  function home() {
    const r = refresh(), plans = E.plansIn(snap.state), byId = new Map(r.topics.map(t => [t.id, t])), subject = $("subject").value, inFocus = id => byId.has(id) && (!subject || infoOf(id).subjectId === subject);
    const booked = snap.state.booked && snap.state.booked.exam === exam() ? snap.state.booked : null, bookedNow = booked && booked.on <= P.today() ? booked : null;
    const today = E.dailyPlan(r, { minutes: Number($("minutes").value), booked: bookedNow, cardsDue: cardsDue() }), parts = [], name = t => t.title + (subject ? "" : " (" + infoOf(t.id).subject + ")");
    const go = (a, t, main) => a.type === "test" ? btn("Open the test", () => openTest(bookedNow), main) : a.type === "flashcards" ? link("Open flashcards", "app/index.html#/flashcards", main) : a.type === "revise" ? btn("Start this plan", () => start(t.id), main)
      : a.type === "due_check" ? btn("Start the check", () => takeCheck(plans.find(p => p.id === a.planId), t.title), main) : a.type === "continue" ? null : a.type === "settle" ? btn("Ask " + t.settle.left + " more", () => attempt(t, "settle"), main) : a.type === "timed" ? btn("Start timed practice", () => attempt(t, "timed"), main) : btn("Answer up to 5 questions", () => attempt(t, a.type), main);
    const head = a => a.type === "test" ? bookedNow.title : a.type === "flashcards" ? "Flashcards due for review" : HEAD[a.type] + name(byId.get(a.topicId));
    const say = a => a.type === "test" ? "You planned this test for " + (bookedNow.on === P.today() ? "today" : day(bookedNow.on)) + "." : a.type === "flashcards" ? count(cardsDue(), "card is", "cards are") + " due." : reason(a, byId.get(a.topicId));
    const body = (a, main) => a.type === "continue" ? steps(plans.find(p => p.id === a.planId), byId.get(a.topicId)) : el("div", { className: "acts" }, go(a, byId.get(a.topicId), main));

    parts.push(unfinished(), testResult());
    const [first, ...more] = today.tasks;
    if (first) {
      parts.push(el("h2", {}, "Today's plan: about " + today.minutes + " minutes"), el("section", { className: "next", style: "margin-top:10px" }, el("h2", {}, head(first)), el("p", {}, say(first)), body(first, true)));
      if (more.length) parts.push(el("ol", {}, more.map(a => el("li", {}, el("div", { className: "step" }, el("strong", {}, head(a)), el("span", { className: "mute" }, "About " + a.minutes + " min")), el("div", { className: "mute" }, say(a)), body(a)))));
    } else parts.push(el("section", { className: "next" }, el("h2", {}, "Nothing is waiting today"), el("p", {}, "Carry on with your usual practice, or choose another subject.")));
    if (today.noRoom.length) parts.push(el("p", { className: "note" }, today.noRoom.map(a => (a.type === "test" ? bookedNow.title : HEAD[a.type] + byId.get(a.topicId).title) + " needs " + a.minutes + " minutes").join(". ") + ". Choose more time, or another day."));
    parts.push(testSection());

    const waiting = plans.filter(p => inFocus(p.topicId) && E.planStatus(p, now()) === "waiting"), closed = plans.filter(p => inFocus(p.topicId) && (p.checks.some(c => c.outcome) || p.result)).reverse().slice(0, 10);
    if (waiting.length) parts.push(el("h2", {}, "Checks coming up"), el("ol", {}, waiting.sort((a, b) => a.dueOn < b.dueOn ? -1 : 1).map(p => el("li", { className: "step" }, el("span", {}, byId.get(p.topicId).title), el("span", { className: "mute" }, day(p.dueOn))))));
    if (closed.length) parts.push(el("h2", {}, "Results so far"), el("ol", {}, closed.map(p => { const c = p.checks.filter(x => x.outcome); return el("li", {}, el("strong", {}, byId.get(p.topicId).title), el("div", { className: "mute" }, "Before: " + p.before.correct + " of " + p.before.total + (c.length ? ". " + c.map(x => (x.n === 1 ? "First check: " : "Second check: ") + x.outcome.correct + " of " + x.outcome.total).join(". ") : "") + ". " + verdict(p))); })));
    const secure = r.topics.filter(t => t.rule === 6 && inFocus(t.id) && !["active", "waiting", "check_due", "check_late"].includes(t.planStatus));
    if (secure.length) parts.push(el("h2", {}, "Move on"), el("p", {}, "You are secure in " + secure.slice(0, 3).map(t => t.title).join("; ") + (secure.length > 3 ? "; and " + (secure.length - 3) + " more" : "") + ". Spend your time elsewhere. A refresher will come up after a month."));

    const pct = x => whole(x * 100) + "%", said = t => t.label || "Keep practising", list = snap.subjects.filter(x => !subject || x.id === subject);
    parts.push(el("details", {}, el("summary", {}, "All " + list.reduce((n, s) => n + s.topics.length, 0) + " topics"), el("p", { className: "mute" }, "The likely range comes from how many questions you have answered. \"Learnt\" is a model estimate."), list.map(x => [el("h2", {}, x.name), el("div", { className: "scroll" }, el("table", {},
      el("thead", {}, el("tr", {}, el("th", {}, "Topic"), el("th", { className: "n" }, "Right first time"), el("th", { className: "n" }, "Likely range"), el("th", { className: "n" }, "Learnt"), el("th", {}, "What it shows"))), el("tbody", {}, x.topics.map(y => byId.get(y.id)).map(t => { const g = t.answered ? E.range(t.recent.correct, t.recent.total) : null;
        return el("tr", {}, el("td", {}, t.title), el("td", { className: "n" }, t.answered ? t.correct + " of " + t.answered : "–"), el("td", { className: "n" }, g ? pct(g[0]) + " to " + pct(g[1]) : "–"), el("td", { className: "n" }, t.answered ? pct(t.bkt) : "–"), el("td", {}, said(t))); }))))])));
    const k = r.skipped, notes = [k.repeat && count(k.repeat, "repeat answer"), k.notScorable && count(k.notScorable, "answer") + " to questions with no reliable key", k.undated && count(k.undated, "older answer") + " with no reliable date", k.helpUsed && count(k.helpUsed, "answer") + " given with help"].filter(Boolean);
    const sure = r.topics.filter(t => t.answered), off = sure.length ? whole(100 * sure.reduce((n, t) => n + t.officialShare * t.answered, 0) / r.counted) : null;
    const b = E.brier(snap.state.predictions);
    parts.push(el("details", {}, el("summary", {}, "How this was worked out"),
      el("p", {}, "This uses your first answer to each question in " + snap.exam + " subjects: " + count(r.counted, "answer") + "." + (notes.length ? " Left out: " + notes.join("; ") + "." : "") + (off === null ? "" : " " + off + "% of them have an official answer key.")),
      el("p", {}, "A topic is judged after 3 questions on 2 different days. Your score leads. A second method, which estimates whether you have learnt it by now, can hold back a \"needs work\" label but cannot create one. When the two disagree, you get 5 more questions."),
      el("p", {}, "Today's plan is the group of tasks worth most in the time you have. Weak topics your exam asks about more often are worth more."),
      el("p", {}, "When you finish a plan, 5 unseen questions are kept for a check 7 days later. A pass is 4 or more, and a second check follows 21 days after it."),
      el("p", {}, "Speed advice starts after 3 right answers with a time. Only time on screen counts."),
      el("p", {}, "Practice, Daily Quiz, mocks, papers and Diagnostics are all included. The newest past papers are kept out of this page's practice until you sit them."),
      b.count > 0 && el("p", {}, "How well each method predicted your last " + count(b.count, "answer") + " (lower is better): your score " + b.statistics.toFixed(3) + ", model estimate " + b.bkt.toFixed(3) + "."),
      el("p", { className: "mute" }, "The links between questions and topics have not been fully reviewed, so treat this as a guide. Engine " + r.engineVersion + ".")));
    show("Next step", parts);
  }

  function fillSubjects(keep) {
    const list = map.subjects.filter(s => map.asks(s.id, papers()));
    $("subject").replaceChildren(el("option", { value: "" }, "All subjects"), ...list.map(s => el("option", { value: s.id }, s.name)));
    $("subject").value = list.some(s => s.id === keep) ? keep : "";
  }
  const remember = () => P.setPrefs({ exam: exam(), subject: $("subject").value, minutes: Number($("minutes").value) });

  P.load().then(m => {
    map = m;
    $("exam").replaceChildren(...P.EXAMS.map(([n], i) => el("option", { value: String(i) }, n)));
    const c = P.prefs(); $("exam").value = String(c.exam); $("minutes").value = String(c.minutes); fillSubjects(c.subject); $("date").value = examDate();
    $("exam").addEventListener("change", guard(() => { fillSubjects($("subject").value); remember(); $("date").value = examDate(); home(); }));
    for (const id of ["subject", "minutes"]) $(id).addEventListener("change", guard(() => { remember(); home(); }));
    $("date").addEventListener("change", guard(() => { P.setPrefs({ dates: { ...P.prefs().dates, [P.EXAMS[exam()][0]]: $("date").value } }); home(); }));
    window.addEventListener("pageshow", guard(e => { if (e.persisted && title.textContent === "Next step") home(); }));
    const ask = /^#placement=([a-z]+)$/.exec(location.hash); if (location.hash) history.replaceState(null, "", location.pathname);
    if (ask) return placement(ask[1]);
    home();
  }).catch(problem);
})();
