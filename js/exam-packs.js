// Lists exam packs (content/packs) inside the old Mock Test screen. The test itself opens in the new app.
(function (g) {
  "use strict";
  let loading = null;
  const safe = id => /^[A-Za-z0-9_-]+$/.test(id);
  const json = path => SukaphaStore.fetchJSON('./content/packs/' + path + '?v=' + SukaphaDataLoader.DATA_VERSION);
  // A missing or broken pack list leaves the existing papers as they are.
  function load() {
    loading ||= json('index.json')
      .then(index => Promise.allSettled(index.packs.filter(safe).map(id => json(id + '/pack.json'))))
      .then(all => all.filter(r => r.status === 'fulfilled' && r.value.schema === 1).map(r => r.value))
      .catch(e => { console.warn('Extra exams could not be loaded', e); loading = null; return []; });
    return loading;
  }
  function saved(key, empty) {
    try { const raw = SukaphaStore.getItem(key); return raw === null ? empty : SukaphaStore.parseBackup(raw); } catch (_) { return empty; }
  }
  const round = x => String(Math.round(x * 100) / 100);
  function el(tag, className, text) { const e = document.createElement(tag); if (className) e.className = className; if (text) e.textContent = text; return e; }
  function link(text, href, primary, label) {
    const a = el('a', 'px-4 py-2 rounded-lg font-bold text-sm text-center ' + (primary ? 'bg-emerald-700 text-white' : 'border border-slate-300 text-slate-700'), text);
    a.href = href; a.setAttribute('aria-label', label); return a;
  }
  function cards(list, pack) {
    const active = saved('sukapha_exam_active_v1', {}), attempts = saved('sukapha_exam_attempts_v1', []);
    const sum = key => pack.sections.reduce((t, s) => t + s[key], 0);
    for (const paper of pack.papers) {
      const mine = Array.isArray(attempts) ? attempts.filter(a => a.paperId === paper.id) : [], last = mine[0], open = !!(active && active[paper.id]);
      const card = el('div', 'mt-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3'), text = el('div'), actions = el('div', 'flex flex-wrap gap-2');
      card.dataset.packPaper = paper.id;
      text.append(el('h3', 'font-bold text-[#1d2f30]', paper.title),
        el('p', 'text-sm text-slate-600', sum('questions') + ' questions · ' + sum('marks') + ' marks · ' + sum('minutes') + ' min · ' + pack.marking.label),
        el('p', 'text-xs mt-1', pack.verification),
        el('p', 'text-xs mt-1 font-semibold', open ? 'In progress: the clock is running' : last ? 'Attempted ' + (mine.length === 1 ? 'once' : mine.length + ' times') + ' · last score ' + round(last.summary.score) + ' of ' + round(last.summary.max) : 'Not attempted'));
      const href = './app/#/exam/' + pack.id + '/' + paper.id;
      if (last && !open) actions.append(link('View Results', href + '?attempt=' + encodeURIComponent(last.id), false, 'View results: ' + paper.title));
      const verb = open ? 'Resume' : last ? 'Reattempt' : 'Start Mock Test';
      actions.append(link(verb, href, true, verb + ': ' + paper.title));
      card.append(text, actions); list.appendChild(card);
    }
  }
  g.SukaphaExamPacks = Object.freeze({ load, cards });
})(window);
