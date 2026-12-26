"""Every edit engine version 2 makes to the built app and older pages. Already applied to this zip: do not run it again.
Keep it as the list of changes to copy into the source project, after the edits in patch_app.py.
Usage: python3 tools/patch_app_v2.py <folder of the version 1 site>. Writes into the current folder. Every edit must match once."""
import sys, os
src = sys.argv[1]
OLD = {'app': 'app-Beu80VFH.js', 'exam': 'ExamRoute-C7Ne8FCn.js', 'acct': 'Account-Dk1Cw3qa.js'}
NEW = {'app': 'app-Beu80VFJ.js', 'exam': 'ExamRoute-C7Ne8FCp.js', 'acct': 'Account-Dk1Cw3qb.js'}
def edit(text, pairs):
    for a, b in pairs:
        assert text.count(a) == 1, (text.count(a), a[:90]); text = text.replace(a, b)
    return text
R = lambda p: open(os.path.join(src, p), encoding='utf8').read()
def put(p, t): open(p, 'w', encoding='utf8').write(t)
app = edit(R('assets/' + OLD['app']), [
    # A saved test may hold CDS or NDA maths questions, so the list of every exam pack is always loaded (not only opened packs).
    ('n.map(e=>e.bank||t.has(e.id)?ni(e.id):Promise.resolve([]))', 'n.map(e=>ni(e.id))'),
    # The top score is the number of questions times the marks for a right answer, for any marking rule.
    ('u=e.marking===`sbi`?c:c*2,d;', 'u=Number((c*n.positive).toFixed(2)),d;'),
    # A test opened from a saved list keeps its title when it is reopened and in Results.
    ('durationSec:t.durationSec,...n?{paper:sf(n.paper)}:{}}', 'durationSec:t.durationSec,...n?{paper:sf(n.paper)}:t.title?{label:t.title}:{}}'),
    # #/solve?open=1 opens the unfinished test at once. The Next step page uses it.
    ('catch(e){n(mf(e)),o(!1)}};return', 'catch(e){n(mf(e)),o(!1)}};i.useEffect(()=>{l&&/[?&]open=1/.test(window.location.hash)&&(window.history.replaceState(null,``,`#/solve`),d(()=>lf(e)))},[]);return'),
    # Seconds on screen are saved with each answer. Time while the tab is hidden is already left out of these figures.
    ('function et(e,t,n,r,i,a){', 'function et(e,t,n,r,i,a,$ms){let $s=$ms>0?{sec:Math.max(1,Math.round($ms/1e3))}:{};'),
    ('push({ts:a,picked:n,correct:r,source:i})', 'push({ts:a,picked:n,correct:r,source:i,...$s})'),
    ('et(X(),n.id,t.answer[0],!!i,`prelims`,t.at)', 'et(X(),n.id,t.answer[0],!!i,`prelims`,t.at,Date.parse(t.at)-e.state.arrivedAt-e.state.awayMs)'),
    ('o,t.paper?`original_paper`:`mock`,a)', 'o,t.paper?`original_paper`:`mock`,a,n[r].activeMs)'),
    # Papers with section clocks do not pause a question's time when the tab is hidden, so their times are not used.
    ('o===s,`exam_pack`,i)', 'o===s,`exam_pack`,i,t.packId===`sbi-po-prelims`?0:t.responses[a].ms)'),
    # The Performance menu opens the new progress page. The older screen stays at #/performance until the source project is found.
    ('{path:`/performance`,label:`Performance`,note:`Accuracy, recall and what to do next`,owner:`new`,old:`index.html#view=performance`,group:`Review`}',
     '{path:`/progress`,label:`Performance`,note:`Progress by subject and topic, levels and heat maps`,owner:`old`,old:`progress.html`,group:`Review`},{path:`/performance`,label:`Older performance screen`,note:`Accuracy, recall and what to do next`,owner:`new`,old:`index.html#view=performance`,group:`Review`,hidden:!0}'),
])
app = app.replace(OLD['exam'], NEW['exam']).replace(OLD['acct'], NEW['acct'])
put('assets/' + NEW['app'], app)
for k in ('exam', 'acct'): put('assets/' + NEW[k], edit(R('assets/' + OLD[k]), [(OLD['app'], NEW['app'])]))
put('app/index.html', edit(R('app/index.html'), [(OLD['app'], NEW['app'])]))
for f in OLD.values():
    if os.path.exists('assets/' + f): os.remove('assets/' + f)
put('js/exam-config.js', edit(R('js/exam-config.js'), [('sbi:{positive:1,negative:0.25}}', 'sbi:{positive:1,negative:0.25},cdsm:{positive:1,negative:1/3},ndam:{positive:2.5,negative:5/6}}')]))
put('data-loader.js', edit(R('data-loader.js'), [('v12-20261226-engine', 'v13-20261226-engine2')]))
put('js/router.js', edit(R('js/router.js'), [('{ label: "Performance", view: "performance", icon:', '{ label: "Performance", href: "progress.html", icon:')]))
put('index.html', edit(R('index.html'), [('<h2 class="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#1d2f30]">Performance</h2>',
    '<h2 class="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#1d2f30]">Performance</h2>\n        <p class="text-sm text-slate-600 mt-1"><a href="progress.html" class="font-semibold text-emerald-800 underline">See your progress by subject and topic</a>. This older screen covers mock tests only.</p>')]))
# Diagnostics: time while the tab is hidden no longer counts towards a question.
put('js/diagnostic-engine.js', edit(R('js/diagnostic-engine.js'), [
    ('    responses[q.id].time_spent_sec += delta;\n    questionStartTs = Date.now();\n  }\n', '''    responses[q.id].time_spent_sec += delta;
    questionStartTs = document.hidden ? null : Date.now();
  }
  document.addEventListener('visibilitychange', () => {
    if (finished || !testData || !responses || !Object.keys(responses).length) return;
    if (document.hidden) recordElapsed(); else questionStartTs = Date.now();
  });
''')]))
