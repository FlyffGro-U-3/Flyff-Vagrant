"""Render static storefront armor portraits from the GLB geometry and textures."""
import concurrent.futures
import importlib.util
import json
from pathlib import Path
import struct
import sys
import numpy as np

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]/'public/flyff-vagrant'
spec=importlib.util.spec_from_file_location('portraits',HERE/'equipment-portraits.py')
art=importlib.util.module_from_spec(spec)
spec.loader.exec_module(art)

def transform(node):
    if 'matrix' in node:
        return np.array(node['matrix']).reshape(4,4).T
    x,y,z,w=node.get('rotation',[0,0,0,1])
    matrix=np.eye(4)
    matrix[:3,:3]=np.array([
        [1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],
        [2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],
        [2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],
    ])*np.array(node.get('scale',[1,1,1]))
    matrix[:3,3]=node.get('translation',[0,0,0])
    return matrix

def render(rel):
    path=ROOT/rel
    raw=path.read_bytes()
    doc=json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]])
    native=art.scene(path,True)
    nodes=doc['nodes']
    worlds={}
    def visit(i,parent):
        n=nodes[i];world=parent@transform(n)
        if 'mesh' in n: worlds[n['mesh']]=world
        for child in n.get('children',[]):visit(child,world)
    for i in doc['scenes'][0]['nodes']:visit(i,np.eye(4))
    chunks=[]
    offset=0
    for i,mesh in enumerate(doc['meshes']):
        world=worlds.get(i,np.eye(4))
        for _ in mesh['primitives']:
            xyz,*rest=native[offset]; offset+=1
            chunks.append((xyz@world[:3,:3].T+world[:3,3],*rest))
    art.paint_pet(chunks,ROOT/'ui/conjuntos'/f'{path.stem}.webp')
    if path.stem=='Bil04_female':
        mesh_types=[m['name'] for m in doc['meshes'] for _ in m['primitives']]
        helmet=[part for part,name in zip(chunks,mesh_types) if name.startswith('equip_helmet_')]
        art.paint_pet(helmet,ROOT/'ui/items/Bil04_female-helm.webp')
    return path.stem

if __name__=='__main__':
    (ROOT/'ui/conjuntos').mkdir(parents=True,exist_ok=True)
    paths=json.loads(Path(sys.argv[1]).read_text())
    with concurrent.futures.ProcessPoolExecutor(max_workers=4) as runner:
        outputs=list(runner.map(render,paths))
    print(f'{len(outputs)} showroom armor images rendered')
