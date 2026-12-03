"""Render the shop jewelry directly from its individual GLB model."""
import concurrent.futures
import importlib.util
from pathlib import Path
import json
import struct
import numpy as np

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]/'public/flyff-vagrant'
spec=importlib.util.spec_from_file_location('showroom',HERE/'showroom-portraits.py')
showroom=importlib.util.module_from_spec(spec)
spec.loader.exec_module(showroom)

def render(path):
    raw=path.read_bytes()
    doc=json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]])
    native=showroom.art.scene(path,True)
    nodes=doc['nodes']
    worlds={}
    def visit(i,parent):
        node=nodes[i]
        world=parent@showroom.transform(node)
        if 'mesh' in node: worlds[node['mesh']]=world
        for child in node.get('children',[]): visit(child,world)
    for i in doc['scenes'][0]['nodes']:visit(i,np.eye(4))
    chunks=[]
    offset=0
    for i,mesh in enumerate(doc['meshes']):
        world=worlds.get(i,np.eye(4))
        for _ in mesh['primitives']:
            xyz,*rest=native[offset]
            offset+=1
            chunks.append((xyz@world[:3,:3].T+world[:3,3],*rest))
    showroom.art.paint_pet(chunks,ROOT/'ui/colecciones'/f'{path.stem}.webp')
    return path.stem

if __name__=='__main__':
    paths=sorted((ROOT/'equipo/colecciones').glob('tienda-*-*.glb'))
    paths=[p for p in paths if p.stem.endswith(('-pendant','-ring1','-ring2'))]
    with concurrent.futures.ProcessPoolExecutor(max_workers=4) as runner:
        results=list(runner.map(render,paths))
    print(f'{len(results)} individual jewelry portraits rendered')
