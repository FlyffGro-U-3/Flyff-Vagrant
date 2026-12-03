"""Convert the pinned Flyff sets and weapons referenced by invasionEquipment.json."""
import importlib.util
import json
import pathlib
import sys
import tempfile

import convertir as c

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
ASSETS = ROOT / 'public/flyff-vagrant'

def load(name):
    spec = importlib.util.spec_from_file_location(name, HERE / (name + '.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

def main():
    selection = json.loads((ROOT / 'src/data/invasionEquipment.json').read_text())
    equipment = load('build-equipment')
    equipment.DEST = ASSETS
    portraits = load('equipment-portraits')
    if len(sys.argv) > 1:
        # Use a read-only checkout of the exact pinned source as the cache.
        import subprocess
        source = pathlib.Path(sys.argv[1]).resolve()
        rev = subprocess.check_output(['git', '-C', source, 'rev-parse', 'HEAD'], text=True).strip()
        if rev != c.REV:
            raise ValueError('Source checkout revision differs from the pinned catalog')
        from descargar import ENTRIES, fetch
        def local_fetch(path):
            entry = ENTRIES.get(path.lower())
            if entry and (source / entry['path']).is_file():
                return source / entry['path']
            return fetch(path)
        c.fetch = equipment.fetch = local_fetch
    manifest = ASSETS / 'equipo.json'
    catalog = json.loads(manifest.read_text())
    families = sorted({family for spec in selection.values() for family in spec['armor']})
    weapons = sorted({weapon for spec in selection.values() for weapon in spec['weapons']})
    with tempfile.TemporaryDirectory(prefix='flyff-invasions-') as scratch:
        c.OUT = pathlib.Path(scratch)
        for family in families:
            paths = {sex: f'equipo/{family}_{sex}.glb' for sex in ('male','female')}
            for sex, path in paths.items():
                if not (ASSETS / path).exists():
                    equipment.outfit(family, sex)
                chunks = portraits.scene(ASSETS / path)
                for slot in ['helm','armor','pants','gloves','boots']:
                    icon = ASSETS / f'ui/items/{family}_{sex}-{slot}.webp'
                    if not icon.exists():
                        portraits.paint(chunks, icon, slot)
            catalog['sets'][family] = paths
        for stem in weapons:
            path = ASSETS / f'equipo/{stem}.glb'
            if not path.exists():
                model = c.GLB()
                root = model.node(stem)
                for i, mesh in enumerate(c.o3d(c.fetch(c.MODEL + stem + '.o3d'))['meshes']):
                    model.mesh(f'item_{i}', mesh, root)
                model.doc['extras'] = {'sourceRevision':c.REV, 'source':stem+'.o3d', 'rights':'Flyff reference resources; see licencias/'}
                model.save(path)
            portraits.paint(portraits.scene(path), ASSETS / f'ui/items/{stem}.webp')
    manifest.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')
    print(f'{len(families)} armor families and {len(weapons)} weapons verified')

if __name__ == '__main__':
    main()
