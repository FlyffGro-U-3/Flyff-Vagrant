"""Bake offline item portraits from the same textured triangles used in combat (NumPy/Pillow)."""
from pathlib import Path
from io import BytesIO
import struct,json,sys
import numpy as np
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[2]
PUBLIC=ROOT/'public'
OUT=PUBLIC/'flyff-vagrant/ui'
def scene(path, textured=False):
    b=path.read_bytes(); length=struct.unpack_from('<I',b,12)[0]
    doc=json.loads(b[20:20+length]);buf=b[length+28:]
    def view(i):
        v=doc['bufferViews'][i];o=v.get('byteOffset',0)
        return buf[o:o+v['byteLength']]
    def attr(i):
        a=doc['accessors'][i]; dtype={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']]
        dim={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        step=np.dtype(dtype).itemsize
        return np.ndarray((a['count'],dim),dtype,buffer=view(a['bufferView']),offset=a.get('byteOffset',0),
                          strides=(doc['bufferViews'][a['bufferView']].get('byteStride',step*dim),step))
    imgs=[np.asarray(Image.open(BytesIO(view(im['bufferView']))).convert('RGBA')) for im in doc.get('images',[])]
    chunks=[]
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            vertices=attr(p['attributes']['POSITION'])
            ids=(attr(p['indices']) if 'indices' in p else np.arange(len(vertices))).reshape(-1,3);xyz=vertices[ids]
            material=doc.get('materials',[{}])[p.get('material',0)];mat=material.get('pbrMetallicRoughness',{})
            t=mat.get('baseColorTexture');rgba=np.tile(np.array(mat.get('baseColorFactor',[.8,.76,.62,1]))*255,(len(ids),1))
            if textured:
                uv=texture=None
                if t and 'TEXCOORD_0' in p['attributes']:
                    tex=doc['textures'][t['index']]
                    texture=imgs[tex['source'] if 'source' in tex else tex['extensions']['EXT_texture_webp']['source']]
                    uv=attr(p['attributes']['TEXCOORD_0'])[ids]
                chunks.append((xyz,uv,texture,rgba[0],material.get('alphaMode','OPAQUE')))
                continue
            if t and 'TEXCOORD_0' in p['attributes']:
                tex=doc['textures'][t['index']];im=imgs[tex['source'] if 'source' in tex else tex['extensions']['EXT_texture_webp']['source']];h,w=im.shape[:2]
                uv=(attr(p['attributes']['TEXCOORD_0'])[ids].mean(axis=1)%1*[w,h]).astype(int)
                rgba=im[uv[:,1]%h,uv[:,0]%w].copy()
            chunks.append((mesh['name'],xyz,rgba))
    return chunks
def paint(chunks,path,slot='',tint=None):
    pos=[];colors=[]
    for name,faces,rgba in chunks:
        if slot and ('equip_'+{'armor':'torso','pants':'torso','helm':'helmet','gloves':'hands','boots':'feet'}[slot]) not in name:continue
        keep=rgba[:,3]>35
        if slot in ['armor','pants']:
            y=faces[:,:,1].mean(axis=1);keep &= (y>=.85 if slot=='armor' else y<.85)
        if keep.any():pos.append(faces[keep]);colors.append(rgba[keep,:3])
    if not pos:return
    pos=np.concatenate(pos);col=np.concatenate(colors).astype(float)
    if tint is not None: col=col*.37+np.mean(col,axis=1)[:,None]*np.array(tint)*.8
    if path.name.startswith('item_'):
        # Choose the broad face, then frame the long axis diagonally.
        _,v=np.linalg.eigh(np.cov(pos.reshape(-1,3).T));coord=pos@v[:,::-1]
        x=coord[:,:,0]*.74-coord[:,:,1]*.67;y=coord[:,:,0]*.67+coord[:,:,1]*.74;depth=coord[:,:,2]
    else:
        x=pos[:,:,0]*.95+pos[:,:,2]*.31;y=pos[:,:,1]*.96-pos[:,:,2]*.27;depth=pos[:,:,2]-.18*pos[:,:,0]+.21*pos[:,:,1]
    xy=np.stack([x,-y],axis=2);lo=xy.min(axis=(0,1));hi=xy.max(axis=(0,1));xy=(xy-(hi+lo)/2)*(174/max(.001,max(hi-lo)))+96
    surface=np.cross(pos[:,1]-pos[:,0],pos[:,2]-pos[:,0]);norms=np.linalg.norm(surface,axis=1);shade=.78+.30*np.abs(surface@np.array([.3,.77,.54]))/np.maximum(norms,1e-9)
    rgb=np.uint8(np.clip(col*shade[:,None],0,255));im=Image.new('RGBA',(192,192));pen=ImageDraw.Draw(im)
    for i in np.argsort(depth.mean(axis=1)):pen.polygon([tuple(p) for p in xy[i]],fill=tuple(rgb[i])+(255,))
    im.resize((96,96),Image.Resampling.LANCZOS).save(path,quality=88)
PETS = 'aibatt mushpang lawolf nyangnyang peakyturtle mothbee bang boo pukepuke nautrepy'.split()

def paint_pet(chunks, path):
    # Orthographic camera, texture sampled per pixel with a depth buffer.
    size=512
    camera=np.array([[.94,-.04,.34],[0,.994,.11],[-.34,-.10,.93]])
    coords=[pos@camera for pos,*_ in chunks]
    lo=np.min([c[:,:,:2].min(axis=(0,1)) for c in coords],axis=0)
    hi=np.max([c[:,:,:2].max(axis=(0,1)) for c in coords],axis=0)
    canvas=np.zeros((size,size,4),dtype=np.uint8)
    depths=np.full((size,size),-np.inf)
    for (xyz,uv,texture,factor,alpha), coord in zip(chunks,coords):
        pixels=(coord[:,:,:2]-(hi+lo)/2)*(.88*size/max(hi-lo))+size/2
        pixels[:,:,1]=size-pixels[:,:,1]
        normals=np.cross(xyz[:,1]-xyz[:,0],xyz[:,2]-xyz[:,0])
        shade=.79+.30*np.abs(normals@np.array([.24,.88,.4]))/np.maximum(1e-10,np.linalg.norm(normals,axis=1))
        for i, (a,b,c) in enumerate(pixels):
            xmin,ymin=np.maximum(0,np.floor(pixels[i].min(axis=0)).astype(int))
            xmax,ymax=np.minimum(size,np.ceil(pixels[i].max(axis=0)).astype(int)+1)
            d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
            if abs(d)<1e-9 or xmin>=xmax or ymin>=ymax:continue
            y,x=np.ogrid[ymin:ymax,xmin:xmax]
            a0=((b[1]-c[1])*(x+.5-c[0])+(c[0]-b[0])*(y+.5-c[1]))/d
            a1=((c[1]-a[1])*(x+.5-c[0])+(a[0]-c[0])*(y+.5-c[1]))/d
            a2=1-a0-a1
            z=a0*coord[i,0,2]+a1*coord[i,1,2]+a2*coord[i,2,2]
            depth=depths[ymin:ymax,xmin:xmax]
            mask=(a0>=0)&(a1>=0)&(a2>=0)&(z>depth)
            if not mask.any():continue
            rgba=np.broadcast_to(factor,(int(mask.sum()),4)).astype(float)
            if texture is not None:
                weights=np.stack([a0[mask],a1[mask],a2[mask]],axis=1)
                samples=((weights@uv[i])%1*np.array([texture.shape[1],texture.shape[0]])).astype(int)
                rgba*=texture[samples[:,1],samples[:,0]]/255
            visible=rgba[:,3]>95 if alpha!='OPAQUE' else np.ones(len(rgba),dtype=bool)
            mask[mask]=visible
            rgba=rgba[visible]
            rgba[:,:3]*=shade[i]
            rgba[:,3]=255
            canvas[ymin:ymax,xmin:xmax][mask]=np.uint8(np.clip(rgba,0,255))
            depth[mask]=z[mask]
    Image.fromarray(canvas).resize((384,384),Image.Resampling.LANCZOS).save(path,quality=91)

if __name__=='__main__' and sys.argv[1:]==['--pets']:
    dest=OUT/'pets';dest.mkdir(exist_ok=True,parents=True)
    for key in PETS:paint_pet(scene(PUBLIC/f'flyff-vagrant/monstruos/{key}.glb',True),dest/(key+'.webp'))
    sys.exit(0)
if __name__=='__main__':
    dest=OUT/'items';dest.mkdir(exist_ok=True,parents=True)
    for f in sorted((PUBLIC/'flyff-vagrant/equipo').glob('*.glb')):
        chunks=scene(f)
        if f.stem.endswith(('_male','_female')):
            for slot in ['helm','armor','pants','gloves','boots']:paint(chunks,dest/(f.stem+'-'+slot+'.webp'),slot)
        else:paint(chunks,dest/(f.stem+'.webp'))
    for key,model,tint in [('red','flyff-vagrant/monstruos/meteonyker',[1.5,.54,.42]),('gold','flyff-vagrant/monstruos/meteonyker',[1.6,1.25,.4]),('kundum','flyff-vagrant/monstruos/glaphan',None),('selupan','flyff-vagrant/monstruos/clockwork',None),('medusa','flyff-vagrant/monstruos/kern',None)]:
        paint(scene(PUBLIC/(model+'.glb')),OUT/('event-'+key+'.webp'),tint=tint)
