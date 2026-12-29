#!/usr/bin/env python3
"""题库打包脚本：题库/**/*.json → js/papers/*.js + js/tiku-data.js + js/tiku-index.js
用法：python3 scripts/build_data.py   （在 deploy 目录下运行）
"""
import json, glob, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
papers = []
errors = []

for f in sorted(glob.glob(os.path.join(ROOT, '题库', '**', '*.json'), recursive=True)):
    try:
        d = json.load(open(f))
    except Exception as e:
        errors.append(f'{f}: JSON解析失败 {e}'); continue
    pid = d.get('paper_id')
    if not pid:
        errors.append(f'{f}: 缺 paper_id'); continue
    nq = 0
    for s in d.get('sections', []):
        for g in s.get('groups', []):
            # 卷面可见字段不得出现批注/整理痕迹
            for m in g.get('materials', []):
                if m.get('label') and ('原文' in m['label'] or '译文' in m['label']):
                    errors.append(f'{pid} {g.get("group_id")}: 材料label含"原文/译文" → 应置 null')
                t = m.get('text') or ''
                if '〔' in t or '〔' in (g.get('lead') or ''):
                    errors.append(f'{pid} {g.get("group_id")}: 材料含〔批注〕')
                if '<u>' in t or '</u>' in t:
                    errors.append(f'{pid} {g.get("group_id")}: 材料含内嵌HTML <u> → 用 ⟪⟫/⟪w⟫ 标记')
            for q in g.get('questions', []):
                nq += 1
                if not q.get('score'):
                    errors.append(f'{pid} 题{q.get("qid")}: 缺分值')
                if q.get('type') == 'choice':
                    opts = q.get('options') or {}
                    if not opts:
                        if '涂黑' not in (q.get('stem') or ''):
                            errors.append(f'{pid} 题{q.get("qid")}: 选择题无选项')
                    else:
                        ans = str(q.get('answer') or '')
                        bad = [c for c in ans if c not in opts]
                        if bad:
                            errors.append(f'{pid} 题{q.get("qid")}: 答案{ans}不在选项中')
                for v in (q.get('options') or {}).values():
                    if '〔' in (v or ''):
                        errors.append(f'{pid} 题{q.get("qid")}: 选项含〔批注〕')
                for field in [q.get('stem') or '', q.get('lead') and g.get('lead') or '']:
                    if '〔原卷' in field or '〔原文' in field:
                        errors.append(f'{pid} 题{q.get("qid")}: 题干含批注')
    papers.append(d)
    print(f'✔ {pid}  {nq} 题')

if errors:
    print('\n=== 校验未通过 ===')
    for e in errors: print('✘', e)
    sys.exit(1)

# 生成 js/papers/<id>.js（做题页懒加载）
os.makedirs(os.path.join(ROOT, 'js', 'papers'), exist_ok=True)
index = []
for p in papers:
    pid = p['paper_id']
    with open(os.path.join(ROOT, 'js', 'papers', f'{pid}.js'), 'w') as fh:
        fh.write('window.TIKU_PAPER=' + json.dumps(p, ensure_ascii=False, separators=(',',':')) + ';')
    nq = sum(len(qs) for s in p['sections'] for g in s['groups'] for qs in [g.get('questions', [])])
    meta = p.get('meta') or {}
    index.append({
        'id': pid, 'title': p.get('title', ''), 'full_name': meta.get('full_name', ''),
        'label': meta.get('label', ''), 'year': meta.get('year', 0),
        'nq': nq, 'provinces': meta.get('provinces', []),
    })

with open(os.path.join(ROOT, 'js', 'tiku-data.js'), 'w') as fh:
    fh.write('window.TIKU_PAPERS = ' + json.dumps(papers, ensure_ascii=False, separators=(',',':')) + ';')
with open(os.path.join(ROOT, 'js', 'tiku-index.js'), 'w') as fh:
    fh.write('window.TIKU_INDEX=' + json.dumps(index, ensure_ascii=False, separators=(',',':')) + ';')

print(f'\n打包完成：{len(papers)} 卷 → js/papers/、tiku-data.js、tiku-index.js')
