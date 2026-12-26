"""Builds the CDS maths pack, fills missing competency links, opens SBI PO maths to the bank and
mock builder, and writes content/engine/skill-map.json. Run from the site folder; safe to run again.
CDS questions come from tools/cds-extract/*.json (read from the four solved PDFs by cds_parse.py)."""
import json, re, os, sys, hashlib
from collections import Counter, defaultdict
sys.path.insert(0, os.path.dirname(__file__))
from cds_keys import *
L = lambda p: json.load(open(p, encoding='utf8'))
def W(p, x, **k):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    json.dump(x, open(p, 'w', encoding='utf8'), ensure_ascii=False, **k)
TAX = {f: L(f'data/taxonomy-v2/{f}.json') for f in ('mathematics', 'english', 'dilr')}
COMP = {c['competency_id']: c for t in TAX.values() for c in t['tier2_competencies']}
TOPIC = {t['topic_id']: t for x in TAX.values() for t in x['topics']}
topic_of = lambda c: COMP[c]['topic_ids'][0]

# ---- 1. CDS Elementary Mathematics pack
PID = 'upsc-cds-maths'; P = f'content/packs/{PID}/'; papers, items, mapping, report = [], [], {}, []
for pid in MAP:
    _, _, year, ses, *_ = pid.split('_'); k = f'{year}_{ses}'; codes = MAP[pid].split(); raw = L(f'tools/cds-extract/{pid}.json')
    stim, own = [], {}
    for (kk, a, b), blocks in STIM.items():
        if kk != k: continue
        if blocks is None:
            first = raw[a-1]['stem']; m = re.match(r'(?s)Passage \(Q\d+–Q\d+\): (.*)\n(.*?)$', first)
            text, ask = m[1], m[2]; raw[a-1]['stem'] = ask; blocks = [T(re.sub(r'\s*\n\s*', ' ', text))]
        sid = f'{pid}_STIM_Q{a:03}_Q{b:03}'; stim.append({'id': sid, 'blocks': blocks})
        for n in range(a, b+1): own[n] = sid
    Q, K = [], []
    for r in raw:
        n = r['n']; key = (k, n); c = 'MATH-C%04d' % int(codes[n-1]); t = topic_of(c)
        stem = STEM.get(key) or re.sub(r'^Passage \(Q[^)]*\): ', '', r['stem'])
        stem = re.sub(r'^Data Sufficiency \(Q91–Q100\): ', 'Data Sufficiency. ', stem)
        stem = re.sub(r'\n(?!(?:\d\.|I{1,3}\.|Statement|Which of|Select the|Question:|In which)\s?)', ' ', stem)
        opts = OPT.get(key) or [r['o'][x] for x in 'abcd']
        assert len(opts) == 4 and all(opts) and len(set(opts)) == 4, key
        assert not re.search(r'same (?:setup|data|p, q|equation|passage)|Passage \(|For the same|\bas Q\d', stem), (key, stem)
        ans = FIX.get(k, {}).get(n, r['printed']); bad = DISPUTED.get(key); tx = TEXT.get(key, {})
        q = {'id': f'{pid}_Q{n:03}', 'number': n, 'section': 'mathematics', 'subject': 'Mathematics', 'page': r['page'], 'topic': TOPIC[t]['name'], 'microtopic': COMP[c]['name'], 'stem': stem, 'options': [{'key': x, 'text': o} for x, o in zip('ABCD', opts)]}
        if n in own: q['stimulusId'] = own[n]
        e = {'id': q['id'], 'answer': None if bad else ans, 'status': 'disputed' if bad else 'provisional', 'guide': tx.get('guide', r['guide']), 'hint': tx.get('hint', r['hint']), 'solution': tx.get('solution', r['solution']), 'shortcut': tx.get('shortcut', r['shortcut']), 'mistake': tx.get('mistake', r['mistake'])}
        if bad: e['reviewNote'] = bad
        elif key in NOTE: e['reviewNote'] = NOTE[key]
        if not bad:
            m = re.match(r'Option \(([A-Da-d])\)', e['solution']); assert m and m[1].upper() == ans, (key, ans, e['solution'][:80])
        assert not re.search(r'\bwait\b|recheck', json.dumps(e), re.I), key
        Q.append(q); K.append(e); mapping[f"Mathematics|{q['topic']}|{q['microtopic']}"] = {'topicId': t, 'competencyId': c, 'confidence': 0.8}
        items.append({'id': q['id'], 'examId': PID, 'group': PID, 'family': 'upsc', 'year': int(year), 'origin': 'pyq', 'regions': [], 'subjectId': 'mathematics', 'topic': q['topic'], 'module': '', 'verification': 'disputed' if bad else 'provisional', 'difficulty': {'level': 'medium', 'method': 'heuristic'}, 'eligible': not bad, 'scored': not bad, 'pack': PID, 'paper': pid, 'competencyId': c})
    for name, x in (('questions', Q), ('key', K), ('stimuli', stim)): W(f'{P}papers/{pid}/{name}.json', x)
    W(f'{P}papers/{pid}/source.json', {'file': f'Sukaphas Parishram CDS ({ses}) {year} Elementary Mathematics (solved PDF)'}, indent=1)
    papers.append({'id': pid, 'title': f'CDS ({ses}) {year} · Elementary Mathematics · Series A', 'year': int(year), 'session': ses, 'booklet': 'A'})
papers.sort(key=lambda p: (-p['year'], p['session']))
W(P+'pack.json', {'schema': 1, 'id': PID, 'authority': 'UPSC', 'exam': 'CDSE Maths', 'title': 'UPSC CDSE Maths', 'examId': PID, 'runner': 'focused', 'marking': {'correct': [1, 1], 'wrong': [1, 3], 'label': '+1 / −0.33'}, 'sections': [{'id': 'mathematics', 'name': 'Elementary Mathematics', 'subjectId': 'mathematics', 'questions': 100, 'marks': 100, 'minutes': 120}], 'verification': 'Answers are from our own worked solutions, not an official UPSC key.', 'papers': papers}, indent=1)
W(P+'items.json', items); W(P+'competencies.json', mapping, indent=1)
W('content/packs/index.json', {'schema': 1, 'packs': ['upsc-cds-maths', 'upsc-nda-maths', 'sbi-po-prelims']}, indent=1)

# ---- 2. Fill the 16 missing links in the older packs
ADD = {'sbi-po-prelims': {'Digit pair counting': 'DILR-C0018', 'Word rearrangement': 'ENG-C0009'},
       'upsc-nda-maths': {'Harmonic expression maximum': 'MATH-C0112', 'Functional equation': 'MATH-C0119', 'Existence of implicit real solution': 'MATH-C0126', 'Curve intersections': 'MATH-C0117', 'Locus from triangle angles': 'MATH-C0075', 'Functional equation with powers': 'MATH-C0119'}}
qs = {}
for p in ADD:
    pk = L(f'content/packs/{p}/pack.json'); it = L(f'content/packs/{p}/items.json'); mp = L(f'content/packs/{p}/competencies.json')
    for x in pk['papers']:
        for q in L(f"content/packs/{p}/papers/{x['id']}/questions.json"): qs[q['id']] = q
    for i in it:
        q = qs[i['id']]; c = i.get('competencyId') or ADD[p].get(q.get('microtopic') or '') or ADD[p].get(q['topic'])
        assert c in COMP, i['id']
        if not i.get('competencyId'):
            i['competencyId'] = c; mp['|'.join([q['subject'], q['topic'], q.get('microtopic') or ''])] = {'topicId': topic_of(c), 'competencyId': c, 'confidence': 0.6}
        if p == 'sbi-po-prelims' and i['subjectId'] == 'aptitude': i['subjectId'] = 'mathematics'
    if p == 'sbi-po-prelims':
        pk['bank'] = ['mathematics']
        for s in pk['sections']:
            if s['id'] == 'quantitative': s['subjectId'] = 'mathematics'
        W(f'content/packs/{p}/pack.json', pk, indent=1)
    W(f'content/packs/{p}/items.json', it); W(f'content/packs/{p}/competencies.json', mp, indent=1); items += it

# ---- 3. Mock builder: SBI PO maths, and keep pack subjects out of the GS mocks
bp = [b for b in L('content/blueprints/blueprints.json') if b['id'] != 'sbi-po-maths']
for b in bp: b['excludeSubjectIds'] = ['aptitude', 'mathematics', 'english', 'reasoning']
GS = ['polity', 'economy', 'geography', 'environment', 'science', 'history', 'current', 'aptitude', 'english', 'reasoning']
bp.append({**bp[0], 'id': 'sbi-po-maths', 'examId': 'sbi-po-prelims', 'name': 'SBI PO Maths', 'totalQuestions': 30, 'durationSec': 1200, 'positiveMarks': 1, 'negativeMarks': 0.25, 'quotas': [], 'difficultyMix': {l: {'easy': 0, 'medium': 1, 'hard': 0} for l in ('easy', 'medium', 'hard')}, 'excludeSubjectIds': GS, 'marking': 'sbi', 'defaultPolicyId': 'sbi-po-maths'})
W('content/blueprints/blueprints.json', bp, indent=1)
po = [p for p in L('content/policies/policies.json') if p['id'] != 'sbi-po-maths']
po.append({'id': 'sbi-po-maths', 'version': 1, 'name': 'SBI PO Maths', 'include': [{'examIds': ['sbi-po-prelims'], 'subjectIds': ['mathematics']}], 'exclude': []})
W('content/policies/policies.json', po, indent=1)

# ---- 4. Tags for every pack question, in the same file as the rest
tg = L('data/competency/question-tags.json'); ci = L('data/competency/competency-index.json')
for i in items:
    c = i['competencyId']; t = topic_of(c)
    tg['tags'][i['id']] = {'subject': i['subjectId'], 'microtopicId': t, 'microtopic': TOPIC[t]['name'], 'topic': i['topic'], 'competencyId': c, 'competency': COMP[c]['name'], 'competencySource': 'taxonomy-v2', 'v2TopicIds': COMP[c]['topic_ids'], 'microtopicConfidence': 'medium', 'competencyConfidence': 'medium', 'assam': False, 'entities': [], 'needsReview': ['not_human_reviewed'], 'suggestedMicrotopicId': None}
    if i['id'] not in ci.setdefault(c, []): ci[c].append(i['id'])
W('data/competency/question-tags.json', tg); W('data/competency/competency-index.json', ci)

# ---- 5. One map of every question for the engine
subs = ['polity', 'history', 'geography', 'economy', 'environment', 'science', 'current', 'aptitude', 'mathematics', 'english', 'reasoning']
names = dict(zip(subs, ['Polity', 'History & Culture', 'Geography', 'Economy', 'Environment', 'General Science', 'Current Affairs', 'Aptitude & Reasoning', 'Mathematics', 'English', 'Reasoning']))
code = {'POL': 'polity', 'HIS': 'history', 'GEO': 'geography', 'ECO': 'economy', 'ENV': 'environment', 'SCI': 'science', 'CA': 'current', 'APT': 'aptitude'}
title = {m['id']: m['title'] for s in subs[:8] for m in L(f'content/recall/{s}.json')}
rows, exams, files, topics = [], [], [], defaultdict(dict)
PIC = 4  # needs a picture, so the Next step page does not ask it
def ix(l, v):
    if v not in l: l.append(v)
    return l.index(v)
moved = 0
pics = {x['id'] for n in subs[:8] for x in L(f'content/app/{n}.json') if x.get('figure') or x.get('questionImage')}
for p in L('content/packs/index.json')['packs']:
    for x in L(f'content/packs/{p}/pack.json')['papers']:
        d = f"content/packs/{p}/papers/{x['id']}/"; bad = {z['id'] for z in L(d+'stimuli.json') if '"image"' in json.dumps(z)}
        pics |= {q['id'] for q in L(d+'questions.json') if q.get('stimulusId') in bad or '"image"' in json.dumps(q)}
ASSAM = 8     # tagged as an Assam question
LEVEL = {'easy': 0, 'medium': 1, 'hard': 2}
usable_opts = lambda o: sum(1 for v in (o.values() if isinstance(o, dict) else [x['text'] for x in o]) if v)
text = {x['id']: x for n in subs[:8] for x in L(f'content/app/{n}.json')}
pack_q, pack_stim = {}, Counter()
for i in items:
    if i['paper'] not in pack_q: pack_q[i['paper']] = {q['id']: q for q in L(f"content/packs/{i['pack']}/papers/{i['paper']}/questions.json")}
for d in pack_q.values(): pack_stim.update(q['stimulusId'] for q in d.values() if q.get('stimulusId'))
stims = ['']   # number 0 means the question stands alone
# Original papers a learner can sit, newest first. The newest of each exam (two for APSC CCE and UPSC CSE) is reserved.
sit = []
for x in L('data/papers/index.json')['papers']:
    e = 'upsc-cse-prelims-gs1' if x['authority'] == 'UPSC' else 'apsc-cce-prelims' if x['exam'] == 'CCE' else 'apsc-allied'
    n = [q['questionId'] for q in L(x['path'])['questions']]
    sit.append({'id': x['paperId'], 'examId': e, 'year': x['year'], 'title': f"{x['authority']} {x['exam']} {x['year']}", 'path': x['path'], 'sec': x['durationSec'], 'n': len(n), 'ids': n, 'gaps': x['unscoredCount'] or 0})
for p in L('content/packs/index.json')['packs']:
    pk = L(f'content/packs/{p}/pack.json')
    for x in pk['papers']:
        n = list(pack_q[x['id']]); sit.append({'id': x['id'], 'examId': pk['examId'], 'year': x['year'], 'title': x['title'], 'pack': p, 'sec': 60 * sum(s['minutes'] for s in pk['sections']), 'n': len(n), 'ids': n, 'gaps': 0, 'when': x.get('date') or x.get('session') or '', 'shift': x.get('shift', '')})
sit.sort(key=lambda x: x['id']); sit.sort(key=lambda x: (x['examId'], x['year'], x.get('when', ''), x.get('shift', ''), -x['gaps'], x['n']), reverse=True)
reserve, left = {}, Counter({'apsc-cce-prelims': 1, 'upsc-cse-prelims-gs1': 1})   # one extra for these two
same = {q['id']: q.get('survivor') or q['id'] for q in L('content/app/bank-index.json')}
taken = set()
for x in sit:
    if x['examId'] in taken and left[x['examId']] <= 0: continue
    if x['examId'] in taken: left[x['examId']] -= 1
    taken.add(x['examId']); x['reserved'] = True
    for q in x['ids']: reserve.setdefault(same.get(q, q), []).append(sit.index(x))
def row(q, s, m, flags, exam, comp, survivor, file, opts, level, stim):
    keep = reserve.get(survivor or q, [])
    rows.append([q, subs.index(s), m, flags, ix(exams, exam), comp, survivor, ix(files, file), opts, LEVEL[level], ix(stims, stim) if stim else 0, keep[0] + 1 if keep else 0])
chapter, chapters = {}, defaultdict(dict)   # microtopic -> topic (chapter), from the recall notes
for s in subs[:8]:
    for m in L(f'content/recall/{s}.json'):
        b = m['body']; chapter[m['id']] = b.get('parent_topic_id'); chapters[s][b.get('parent_topic_id')] = b.get('parent_topic_title')
for q in L('content/app/bank-index.json'):
    m = q.get('module') or tg['tags'][q['id']]['microtopicId']; s = code[m.split('-')[0]]; moved += s != q['subjectId']
    topics[s][m] = title.get(m) or tg['tags'][q['id']]['microtopic']
    row(q['id'], s, m, (PIC if q['id'] in pics else 0) + (1 if q['eligible'] and q['scored'] else 0) + (2 if q['verification'] in ('official', 'owner_verified') else 0) + (ASSAM if 'assam' in q['regions'] else 0),
        q['examId'], tg['tags'][q['id']]['competencyId'], q.get('survivor') if q.get('survivor') != q['id'] else 0, q['subjectId'], usable_opts(text[q['id']]['options']), q['difficulty']['level'], '')
for i in items:
    t = topic_of(i['competencyId']); topics[i['subjectId']][t] = TOPIC[t]['name']; q = pack_q[i['paper']][i['id']]; st = q.get('stimulusId') or ''
    row(i['id'], i['subjectId'], t, (1 if i['scored'] and i['eligible'] else 0) + (PIC if i['id'] in pics else 0), i['examId'], i['competencyId'], 0, f"{i['pack']}/{i['paper']}", usable_opts(q['options']), i['difficulty']['level'], st if pack_stim[st] > 1 else '')
assert all(r[2] and r[5] for r in rows) and len({r[0] for r in rows}) == len(rows)
assert all(2 <= r[8] <= 5 for r in rows if r[3] & 1), 'every usable question needs its number of options'
diag = {}
iv = L('data/diagnostic/academic_interventions.json')
for test, f in (('apsc', 'apsc_diagnostic_01'), ('adre', 'curated_test_01')):
    for q in L(f'data/diagnostic/{f}.json')['questions']:
        v = iv[f"{test}:{q['id']}"]; m = next((x['id'] for x in v.get('recall_modules', []) if x['id'] in title), None)
        diag[f"{test}:{q['id']}"] = [v['source_question_id'] if test == 'apsc' else None, m, q['answer']]
def topic_row(s, t, n):
    x = {'id': t, 'title': n}
    if t in title: x['note'] = 1
    if t in TOPIC: x['pre'] = [p for p in TOPIC[t].get('prerequisite_topic_ids', []) if p in topics[s]]
    if len(chapters[s]) > 1 and chapter.get(t): x['ch'] = chapter[t]   # with one chapter or none, each microtopic is its own topic
    return x
detail = sorted({r[5] for r in rows if r[1] >= 8})
W('content/engine/skill-map.json', {'version': 2, 'note': 'Built by tools/build_content.py. Links are proposed, not human reviewed.',
    'columns': ['id', 'subject', 'topic', 'flags: 1 usable, 2 official key, 4 needs a picture, 8 Assam', 'exam', 'competency', 'survivor', 'file', 'options', 'difficulty: 0 easy, 1 medium, 2 hard', 'shared passage or table (0 none)', 'reserved paper number (0 none, else position in papers + 1)'],
    'subjects': [{'id': s, 'name': names[s], 'chapters': [{'id': c, 'title': n} for c, n in chapters[s].items()] if len(chapters[s]) > 1 else [], 'topics': [topic_row(s, t, n) for t, n in sorted(topics[s].items())]} for s in subs],
    'exams': exams, 'files': files, 'papers': [{k: x[k] for k in ('id', 'examId', 'year', 'title', 'path', 'pack', 'sec', 'n', 'reserved') if k in x} for x in sit],
    'details': {c: COMP[c]['name'] for c in detail}, 'questions': rows, 'diagnostics': diag}, separators=(',', ':'))
print('reserved', [x['id'] for x in sit if x.get('reserved')])
for f in ('recall', 'flashcards'): W(f'content/{f}/mathematics.json', [])   # none yet; the app asks for them
print('pictures', len(pics), 'CDS', len(items)-540, 'tags', len(tg['tags']), 'rows', len(rows), 'moved subject by topic', moved, 'diag linked', sum(bool(d[0] or d[1]) for d in diag.values()), 'of', len(diag))
for n, s in enumerate(subs):
    r = [x for x in rows if x[1] == n]; g = Counter(x[2] for x in r if x[3] & 1); print(f'{s:12} q {len(r):5} usable {sum(x[3]&1 for x in r):5} official {sum(x[3]&3==3 for x in r):5} topics {len(topics[s]):3} with>=10 usable {sum(v>=10 for v in g.values())}')
