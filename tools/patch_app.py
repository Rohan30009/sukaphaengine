"""Applies this update's small changes to the built app files. Reads the previous build (folder given as the
first argument) and writes renamed copies, so browsers do not keep an old copy. Every edit must match exactly once."""
import sys, os
src = sys.argv[1]; OLD = {'app': 'app-Beu80VFG.js', 'exam': 'ExamRoute-C7Ne8FCm.js', 'acct': 'Account-Dk1Cw3qz.js'}
NEW = {'app': 'app-Beu80VFH.js', 'exam': 'ExamRoute-C7Ne8FCn.js', 'acct': 'Account-Dk1Cw3qa.js'}
def edit(text, pairs):
    for a, b in pairs:
        assert text.count(a) == 1, (text.count(a), a[:90]); text = text.replace(a, b)
    return text
R = lambda p: open(os.path.join(src, p), encoding='utf8').read()
def put(p, t): open(p, 'w', encoding='utf8').write(t)
app = edit(R('assets/' + OLD['app']), [
    # A pack may open only some of its subjects to the question bank and mock builder.
    ('t.bank&&e.inBank.push(...i.value)', 't.bank&&e.inBank.push(...i.value.filter(e=>t.bank===!0||t.bank.includes(e.subjectId)))'),
    # SBI PO Maths mock: names, one mark a question, and its time in minutes.
    ('cds_mode:{label:`CDSE GK`,pool:`upsc_cds`,marking:`cds`}}', 'cds_mode:{label:`CDSE GK`,pool:`upsc_cds`,marking:`cds`},sbi_mode:{label:`SBI PO Maths`,pool:`sbi-po-maths`,marking:`sbi`}}'),
    ('"cds-gk":`cds_mode`}', '"cds-gk":`cds_mode`,"sbi-po-maths":`sbi_mode`}'),
    ('cds_mode:`CDSE GK mock`}', 'cds_mode:`CDSE GK mock`,sbi_mode:`SBI PO Maths mock`}'),
    ('h={cds_mode:`CDSE Mock · `,', 'h={sbi_mode:`SBI PO Maths Mock · `,cds_mode:`CDSE Mock · `,'),
    ('l=r.score,u=c*2,d;', 'l=r.score,u=e.marking===`sbi`?c:c*2,d;'),
    ('x.durationSec/3600,` hours, +`', 'x.durationSec<3600?x.durationSec/60:x.durationSec/3600,x.durationSec<3600?` minutes, +`:` hours, +`'),
    # A link can open the mock builder on one exam: #/mocks?exam=sbi-po-maths
    ('let[t,n]=i.useState(e.blueprints[0].id),[r,o]=i.useState(e.blueprints[0].defaultPolicyId)', 'let $bp=e.blueprints.find(e=>e.id===new URLSearchParams(window.location.hash.split(`?`)[1]??``).get(`exam`))??e.blueprints[0],[t,n]=i.useState($bp.id),[r,o]=i.useState($bp.defaultPolicyId)'),
    # Next step in the menu, and its plans in the backup and account sync.
    ('{path:`/revision`,label:`Revision`,', '{path:`/next`,label:`Next step`,note:`What to work on now, and your checks`,owner:`old`,old:`next-step.html`,group:`Review`},{path:`/revision`,label:`Revision`,'),
    ('[`apsc_study_material_ah_v1`,null]]', '[`apsc_study_material_ah_v1`,null],[`sukapha_engine_v1`,`plans`]]'),
])
app = app.replace(OLD['exam'], NEW['exam']).replace(OLD['acct'], NEW['acct'])
put('assets/' + NEW['app'], app)
for k in ('exam', 'acct'): put('assets/' + NEW[k], edit(R('assets/' + OLD[k]), [(OLD['app'], NEW['app'])]))
put('app/index.html', edit(R('app/index.html'), [(OLD['app'], NEW['app'])]))
for f in OLD.values():
    if os.path.exists('assets/' + f): os.remove('assets/' + f)
put('js/store.js', edit(R('js/store.js'), [('"sukapha_exam_active_v1","sukapha_exam_attempts_v1",', '"sukapha_exam_active_v1","sukapha_exam_attempts_v1","sukapha_engine_v1",')]))
put('js/exam-config.js', edit(R('js/exam-config.js'), [('raw:{positive:1,negative:0}}', 'raw:{positive:1,negative:0},sbi:{positive:1,negative:0.25}}')]))
put('data-loader.js', edit(R('data-loader.js'), [('v11-20261226-allpapers', 'v12-20261226-engine')]))
r = R('js/router.js'); i = r.index('{ label: "Revision", view: "revision-bank"'); j = r.index('icon: `', i) ; k = r.index('` }', j) + 3
put('js/router.js', r[:i] + '{ label: "Next step", href: "next-step.html", ' + '''icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M12.5 6l6 6-6 6"/></svg>` },\n        ''' + r[i:])

# The older screens stay APSC/UPSC only, so they link to the maths in the new app.
put('index.html', edit(R('index.html'), [("""<button type="button" data-mock-preset="cds_mode" class="mt-radio-btn">
                    <span class="mt-radio-dot"></span>
                    <span>CDSE GK</span>
                  </button>""", """<button type="button" data-mock-preset="cds_mode" class="mt-radio-btn">
                    <span class="mt-radio-dot"></span>
                    <span>CDSE GK</span>
                  </button>
                  <a href="app/index.html#/mocks?exam=sbi-po-maths" class="mt-radio-btn">
                    <span class="mt-radio-dot"></span>
                    <span>SBI PO Maths</span>
                  </a>""")]))
put('js/prelims-ui-functions.js', edit(R('js/prelims-ui-functions.js'), [('subjEl.innerHTML = allBtn + items;', """subjEl.innerHTML = allBtn + items + `<a href="app/index.html#/bank?subject=mathematics" class="pre-subj-btn"><span class="truncate">Mathematics (SBI PO)</span></a>`;""")]))
