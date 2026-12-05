#!/usr/bin/env python3
"""Build the dated U.S. coverage register and searchable model catalogue offline.

Research records are not playable clues. Only locally present, visually reviewed
photographs/crops enter cars.json. Optional --epa-csv imports the official EPA
1984+ vehicle download using baseModel, retaining certified variants as aliases.
EPA certification is evidence of a U.S. vehicle record, not proof of retail sale.
--publish-clues installs reviewed variants of existing licensed photos.
--check verifies generated outputs are current without writing them.
"""
import argparse
import csv
import hashlib
import json
import pathlib
import re
import unicodedata
from urllib.parse import unquote

ROOT = pathlib.Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / 'scripts'
DETAIL = ROOT / 'src/detail'
CHECKED = '2026-12-04'
EPA_SOURCE = 'https://www.fueleconomy.gov/feg/ws/index.shtml'
RESEARCH = [
    'us-market-domestic.json', 'us-market-asian.json', 'us-market-european.json',
    'us-market-historical-domestic.json', 'us-market-historical-asian.json',
    'us-market-historical-european.json',
]

def norm(value):
    return re.sub('[^a-z0-9]', '', unicodedata.normalize('NFKD', value).encode('ascii', 'ignore').decode().lower())

def key(make, model):
    return norm(make) + ':' + norm(model)

def read(path):
    return json.loads(path.read_text())

def family_answer(make, model):
    for rule in read(SCRIPTS / 'us-market-answer-families.json'):
        if norm(make) == norm(rule['make']) and norm(model) in {norm(m) for m in [rule['answer'], *rule['models'], *rule['aliases']]}:
            return rule['answer']
    return model

def answer_families(bank):
    for rule in read(SCRIPTS / 'us-market-answer-families.json'):
        for car in bank:
            if norm(car['make']) == norm(rule['make']) and norm(car['model']) in {norm(m) for m in [rule['answer'], *rule['models']]}:
                car['aliases'] = sorted(set([*car['aliases'], car['model'], *rule['aliases']]) - {rule['answer']})
                car['model'] = rule['answer']

def items(data):
    return data.get('models', []) + [dict(make=b['make'], **m) for b in data.get('brands', []) for m in b['models']]

def strings(value):
    return [value] if isinstance(value, str) else value or []

def candidates():
    result = {}
    for path in sorted(SCRIPTS.glob('us-market-*-photo-candidates.json')):
        data = read(path)
        entries = data.get('candidates', []) + [dict(make=m['make'], model=m['model'], **c) for m in data.get('models', []) for c in m.get('candidates', []) if 'make' not in c]
        entries += [c for m in data.get('models', []) for c in m.get('candidates', []) if 'make' in c]
        for entry in entries:
            assert unquote(entry['sourceUrl']).startswith('https://commons.wikimedia.org/wiki/File:'), entry
            k = key(entry['make'], entry['model'])
            result.setdefault(k, {})[entry['sourceUrl']] = entry
    return result

def validate_crop(car, crop):
    assert len(crop) == 4
    x, y, w, h = crop
    assert all(isinstance(v, (int, float)) for v in crop)
    assert x >= 0 and y >= 0 and w > 0 and h > 0 and x + w <= 1.00001 and y + h <= 1.00001, car['id']
    assert abs(w * car['width'] - h * car['height']) < 2, car['id']

def validate_clue(car, clue):
    validate_crop(car, car['crop']); validate_crop(car, clue['hintCrop'])
    x, y, w, h = car['crop']; hx, hy, hw, hh = clue['hintCrop']
    assert hx <= x + .001 and hy <= y + .001 and hx + hw >= x + w - .001 and hy + hh >= y + h - .001, car['id']
    assert clue['category'] in ['lighting', 'bodywork', 'gear controls', 'dashboard', 'upholstery', 'wheels', 'trim']
    assert clue['difficulty'] in ['easy', 'medium', 'hard']
    assert clue['segment'] in ['everyday', 'performance', 'special']
    assert clue['era'] in ['classic', 'modern']

def publish_clues(bank, profiles):
    bank = [c for c in bank if not re.match(r'us-(?:detail|domestic|import)-', c['id'])]
    for manifest in ['us-market-domestic-reviewed-photos.json', 'us-market-import-reviewed-photos.json']:
        path = SCRIPTS / manifest
        if not path.exists(): continue
        for entry in read(path):
            assert entry['visualReview'] is True
            car, clue = entry['car'], entry['clue']
            assert re.fullmatch(r'us-(domestic|import)-\d{3}', car['id']), car['id']
            image = ROOT / 'public' / car['image'].lstrip('/')
            assert image.is_file() and image.read_bytes()[:4] == b'RIFF', car['id']
            assert car['author'] and car['licenseUrl'].startswith('https://')
            assert re.search(r'CC|Public domain|^Attribution$', car['license'], re.I), car['id']
            assert unquote(car['sourceUrl']).startswith('https://commons.wikimedia.org/wiki/File:'), car['id']
            validate_clue(car, clue)
            bank.append(car); profiles[car['id']] = clue
    path = SCRIPTS / 'us-market-reviewed-clues.json'
    if not path.exists():
        return bank, {c['id']: profiles[c['id']] for c in bank}
    originals = {c['id']: c for c in bank if not c['id'].startswith('us-detail-')}
    added = []
    for spec in read(path):
        assert spec['visualReview'] is True, spec['id']
        assert re.fullmatch(r'us-detail-\d{3}', spec['id']), spec['id']
        base = originals[spec['baseId']]
        assert (ROOT / 'public' / base['image'].lstrip('/')).is_file(), spec['id']
        car = dict(base, id=spec['id'], detail=spec['detail'], crop=spec['crop'])
        profile = {k: spec[k] for k in ['category', 'difficulty', 'segment', 'era', 'hintCrop']}
        validate_clue(car, profile)
        added.append(car); profiles[car['id']] = profile
    bank = list(originals.values()) + added
    assert len({c['id'] for c in bank}) == len(bank)
    return bank, {c['id']: profiles[c['id']] for c in bank}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--epa-csv', type=pathlib.Path)
    parser.add_argument('--publish-clues', action='store_true')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    bank = read(DETAIL / 'cars.json'); profiles = read(DETAIL / 'clues.json')
    if args.publish_clues:
        bank, profiles = publish_clues(bank, profiles)
    # Reset generated aliases to the reviewed baseline on every rebuild.
    original_aliases = read(SCRIPTS / 'us-market-original-aliases.json')
    for car in bank:
        if car['id'] in original_aliases: car['aliases'] = original_aliases[car['id']].copy()
    answer_families(bank)
    by_id = {c['id']: c for c in bank}
    photo_candidates = candidates()
    rows = {}
    loaded, missing = [], []
    for filename in RESEARCH:
        path = SCRIPTS / filename
        if not path.exists():
            missing.append(filename); continue
        data = read(path); loaded.append(filename)
        for source in items(data):
            make, model = source['make'], source['model']
            k = key(make, model)
            row = rows.setdefault(k, dict(id='us-' + hashlib.sha256(k.encode()).hexdigest()[:12], make=make, model=model,
                aliases=[], sourceUrls=[], evidence=[], existingBankIds=[], notes=[], verifiedUS=False, currentlyAdvertised=False))
            urls = source.get('sourceUrls', strings(source.get('officialUrl')))
            assert urls and all(u.startswith('https://') for u in urls), (filename, make, model)
            uncertain = source.get('uncertainUSSale', False) or source.get('requiresUsAvailabilityReview', False) or source.get('familyReviewRequired', False)
            availability = source.get('availability')
            historical_status = source.get('usMarketStatus', '')
            verified = not uncertain and (availability in ['current', 'legacy'] or historical_status.startswith('confirmed-us') or 'uncertainUSSale' in source)
            row['verifiedUS'] |= verified
            row['currentlyAdvertised'] |= availability == 'current' and not uncertain
            row['aliases'].extend(source.get('aliases', [])); row['sourceUrls'].extend(urls)
            row['existingBankIds'].extend(source.get('existingBankIds', []))
            row['notes'].extend(strings(source.get('notes')))
            row['evidence'].append(dict(researchFile=filename, verifiedUS=verified, record=source))
    # Keep certification records explicit; never turn an EPA row into a verified
    # historical retail interval, or silently assert coverage before 1984.
    epa_path = args.epa_csv or SCRIPTS / 'us-market-epa-records.json'
    epa_records = []
    if args.epa_csv:
        grouped = {}
        with args.epa_csv.open(newline='', encoding='utf-8-sig') as file:
            for value in csv.DictReader(file):
                make = value['make'].strip(); model = (value.get('baseModel') or value.get('basemodel') or value['model']).strip()
                if not make or not model: continue
                k = key(make, model)
                e = grouped.setdefault(k, dict(make=make, model=model, aliases=[], years=[], sourceUrl=EPA_SOURCE, evidenceType='epa-certification-not-retail-proof'))
                e['aliases'].append(value['model']); e['years'].append(int(value['year']))
        epa_records = [{**e, 'aliases': sorted(set(e['aliases'])), 'years': sorted(set(e['years']))} for e in grouped.values()]
    elif epa_path.exists():
        epa_records = read(epa_path)
    # Certification applicants include importers and conversion businesses.
    # Retain all source rows in the register, but expose EPA-only answers only
    # under independently researched vehicle makes. Normalize known legal names.
    answer_makes = {norm(c['make']): c['make'] for c in bank}
    answer_makes.update({norm(r['make']): r['make'] for r in rows.values() if r['verifiedUS']})
    epa_make_aliases = {'mclarenautomotive': 'McLaren', 'ineosautomotive': 'Ineos',
        'americanmotorscorporation': 'AMC', 'avanticorporation': 'Avanti'}
    for e in epa_records:
        k = key(e['make'], e['model'])
        row = rows.setdefault(k, dict(id='us-' + hashlib.sha256(k.encode()).hexdigest()[:12], make=e['make'], model=e['model'],
            aliases=[], sourceUrls=[], evidence=[], existingBankIds=[], notes=[], verifiedUS=False, currentlyAdvertised=False))
        row['aliases'].extend(e['aliases']); row['sourceUrls'].append(EPA_SOURCE)
        row['evidence'].append(dict(researchFile='us-market-epa-records.json', verifiedUS=False, record=e))
    # Apply documented regional/body-style names before joining broad EPA base
    # names. Otherwise e.g. Yukon XL can become a second answer that incorrectly
    # loses against the photographed Yukon family.
    for row in rows.values():
        if not row['verifiedUS']: continue
        same_make = [c for c in bank if norm(c['make']) == norm(row['make'])]
        aliases = {norm(a) for a in [row['model'], *row['aliases']]}
        direct = [c for c in same_make if norm(c['model']) == norm(family_answer(row['make'], row['model']))]
        matched = direct or [c for c in same_make if norm(row['model']) in {norm(a) for a in c['aliases']}]
        if len({key(c['make'], c['model']) for c in matched}) == 1:
            for car in matched: car['aliases'] = sorted(set([*car['aliases'], row['model'], *row['aliases']]) - {car['model']})
    def scoped_aliases(make, model, aliases):
        family_names = {norm(family_answer(r['make'], r['model'])) for r in rows.values() if r['verifiedUS'] and norm(r['make']) == norm(make)}
        family_names.add(norm(model))
        result = []
        for alias in aliases:
            q = norm(alias).removeprefix('new')
            owners = [name for name in family_names if q.startswith(name)]
            owner = max(owners, key=len) if owners else None
            if not owner or owner == norm(model): result.append(alias)
        return result
    # The prejoin can bring broad aliases along through another row. Scope those
    # to the longest researched retail family, e.g. Velar is not Range Rover.
    for car in bank:
        car['aliases'] = scoped_aliases(car['make'], car['model'], car['aliases'])
    catalogue = []
    for k, row in rows.items():
        aliases = {norm(a) for a in [row['model'], *row['aliases']]}
        same_make = [c for c in bank if norm(c['make']) == norm(row['make'])]
        canonical = [c for c in same_make if norm(c['model']) == norm(family_answer(row['make'], row['model']))]
        matches = canonical
        if not matches:
            matches = [c for c in same_make if norm(row['model']) in {norm(a) for a in c.get('aliases', [])}]
        row['existingBankIds'].extend(c['id'] for c in matches)
        row['existingBankIds'] = sorted(set(row['existingBankIds']))
        assert all(i in by_id for i in row['existingBankIds']), row
        row['aliases'] = sorted(set(row['aliases']) - {row['model']})
        row['sourceUrls'] = sorted(set(row['sourceUrls'])); row['notes'] = list(dict.fromkeys(row['notes']))
        row['photoCandidates'] = sorted(photo_candidates.get(k, {}).values(), key=lambda c: c['sourceUrl'])
        row['photoStatus'] = 'family-photo-present' if row['existingBankIds'] else 'source-researched' if row['photoCandidates'] else 'needs-source'
        canonical_make = epa_make_aliases.get(norm(row['make']), answer_makes.get(norm(row['make'])))
        if row['verifiedUS'] or (canonical_make and any(e['researchFile'] == 'us-market-epa-records.json' for e in row['evidence'])):
            # Regional marketing names linked to a photographed family must be
            # synonyms of its answer, not a second, incorrectly scored answer.
            base = by_id[row['existingBankIds'][0]] if row['existingBankIds'] else row
            catalogue.append(dict(id=base['id'], make=canonical_make or base['make'], model=base['model'],
                aliases=sorted(set(scoped_aliases(canonical_make or base['make'], base['model'], [row['model'], *row['aliases'], *base.get('aliases', [])])) - {base['model']})))
    rows = sorted(rows.values(), key=lambda r: (r['make'].casefold(), r['model'].casefold()))
    verified = [r for r in rows if r['verifiedUS']]
    register = dict(schemaVersion=1, checkedAt=CHECKED, scope='Every model family ever sold in the United States, including discontinued makes; catalogue still in progress.',
        complete=False, sourceFiles=loaded, missingResearchFiles=missing,
        limitations=['This is a sourced working register, not an exhaustive all-history claim.',
            'EPA 1984+ backbone is imported only when a source CSV is supplied; certification does not establish retail delivery.',
            'Earlier cars, low-volume makers, coachbuilders and gray imports require individual retail evidence.',
            'Family photos can depict another generation or market specification. Photo candidates are not playable coverage.'],
        summary=dict(researchedFamilies=len(rows), verifiedUSFamilies=len(verified), currentlyAdvertised=sum(r['currentlyAdvertised'] for r in rows),
            verifiedFamiliesWithPhoto=sum(bool(r['existingBankIds']) for r in verified),
            verifiedFamiliesWithCandidate=sum(not r['existingBankIds'] and bool(r['photoCandidates']) for r in verified),
            playableModels=len({key(c['make'], c['model']) for c in bank}), playableClues=len(bank), epaFamilies=len(epa_records)), models=rows)
    outputs = {SCRIPTS / 'us-market-coverage.json': register, DETAIL / 'vehicles.json': catalogue}
    if args.epa_csv: outputs[SCRIPTS / 'us-market-epa-records.json'] = epa_records
    if args.publish_clues:
        outputs[DETAIL / 'cars.json'] = bank; outputs[DETAIL / 'clues.json'] = profiles
    for path, value in outputs.items():
        content = json.dumps(value, ensure_ascii=False, indent=2) + '\n'
        if args.check:
            assert path.exists() and path.read_text() == content, f'Generated output is stale: {path}'
        else:
            temp = path.with_suffix(path.suffix + '.tmp'); temp.write_text(content); temp.replace(path)
    if args.publish_clues and not args.check:
        credits = ['# Car photograph credits', '', 'Each photograph was resized and converted to WebP. The game displays selected crops. Photographs are licensed independently of application code. CC BY-SA adaptations remain available under the same license as their source.', '', '| File | Car | Photographer | License | Original |', '| --- | --- | --- | --- | --- |']
        used = set()
        for car in bank:
            if car['image'] in used: continue
            used.add(car['image'])
            author = car['author'].replace('|', '\\|').replace('\n', ' ')
            credits.append(f"| {car['image'].rsplit('/', 1)[1]} | {car['make']} {car['model']} | {author} | [{car['license']}]({car['licenseUrl']}) | [Source]({car['sourceUrl']}) |")
        (ROOT / 'public/cars/CREDITS.md').write_text('\n'.join(credits) + '\n')
    print(json.dumps(register['summary'], indent=2))

if __name__ == '__main__': main()
