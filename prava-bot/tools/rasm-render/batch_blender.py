"""Render supported original scenes into a staging directory for visual review.

Usage: python3 batch_blender.py --out /tmp/review --jobs 2
The live webapp assets are never overwritten by this command.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import shutil
import subprocess

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]

def supported(q):
    p = q.get('pic') or {}
    if p.get('t') == 'road':
        if set(p) - {'t','cars','zebra','peds','signs','solid','oneway','lanes'} or not p.get('cars'):
            return False
        lanes = p.get('lanes', 2)
        if lanes not in (2,3) or (lanes==3 and not p.get('oneway')):
            return False
        if p.get('peds') not in (None,'L','R') or (p.get('peds') and not p.get('zebra')):
            return False
        if any(side!='R' or code!='5.16' for side,code in p.get('signs',{}).items()):
            return False
        for c in p['cars']:
            if set(c)-{'c','from','go','y','lane'} or c.get('c') not in ('red','blue','green','yellow','white','black','orange'):
                return False
            if c.get('from') not in ('N','S') or (p.get('oneway') and c['from']!='S') or c.get('go','straight') not in ('straight','none','stop','back'):
                return False
            if c.get('lane') is not None and (not p.get('oneway') or c['lane'] not in range(lanes)):
                return False
        return True
    if p.get('t') != 'x' or not p.get('cars'):
        return False
    if set(p) - {'t', 'cars', 'tram', 'main', 'signs'}:
        return False
    if any(k not in ('2.1', '2.4', '2.5') for k in p.get('signs', {}).values()):
        return False
    for c in p['cars']:
        if set(c) - {'kind', 'c', 'from', 'go', 'd'}:
            return False
        kind = c.get('kind', 'car')
        if kind not in ('car', 'tram') or c['from'] not in ('N', 'S', 'E', 'W'):
            return False
        if kind == 'tram' and (not p.get('tram') or c['from'] not in ('E', 'W') or c.get('go', 'straight') != 'straight'):
            return False
        if kind == 'car' and (c.get('c') not in ('red', 'blue', 'green', 'yellow', 'white', 'black', 'orange') or c.get('go', 'straight') not in ('straight', 'left', 'right', 'none', 'stop')):
            return False
    return True

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--jobs', type=int, default=1, choices=(1, 2, 3, 4))
    parser.add_argument('--threads', type=int, default=4)
    parser.add_argument('--list', action='store_true')
    parser.add_argument('ids', nargs='*')
    args = parser.parse_args()
    bank = json.loads((ROOT / 'questions.json').read_text())
    ids = [str(q['id']) for q in bank if supported(q)]
    if args.ids:
        unsupported = set(args.ids) - set(ids)
        if unsupported:
            parser.error(f'Unsupported IDs: {sorted(unsupported)}')
        ids = args.ids
    if args.list:
        print('\n'.join(ids)); return
    args.out.mkdir(parents=True, exist_ok=True)
    by_id = {str(q['id']): q for q in bank}
    # Identical situations can ask different questions about the same image.
    # Render the geometry once and reuse it for those question IDs.
    groups = {}
    for qid in ids:
        key = json.dumps(by_id[qid]['pic'], sort_keys=True, ensure_ascii=False)
        groups.setdefault(key, []).append(qid)
    def render(qid):
        image = args.out / f'{qid}.png'
        cmd = ['blender', '-b', '-t', str(args.threads), '--python-exit-code', '1', '--python', str(HERE/'blender_cross.py'), '--', qid, str(image.resolve())]
        result = subprocess.run(cmd, capture_output=True, text=True)
        if result.returncode or not image.exists():
            raise RuntimeError(f'{qid}: {result.stderr[-1200:]} {result.stdout[-1200:]}')
        return qid, image
    representatives = {group[0]: group for group in groups.values()}
    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        for qid, image in pool.map(render, representatives):
            print(f'{qid}: {image}', flush=True)
            for duplicate in representatives[qid][1:]:
                dest = args.out / f'{duplicate}.png'
                shutil.copyfile(image, dest)
                print(f'{duplicate}: {dest} (shared scene)', flush=True)

if __name__ == '__main__':
    main()
