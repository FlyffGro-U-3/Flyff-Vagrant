"""Extract animation tracks only from FlyffGro-U-3/Animaciones-de-alas- (fbb80a56)."""
import json
from pathlib import Path
import struct
import sys

def tracks(path):
    glb = Path(path).read_bytes()
    length, = struct.unpack_from('<I', glb, 12)
    doc = json.loads(glb[20:20+length])
    binary = glb[28+length:]

    def read(index):
        acc = doc['accessors'][index]
        view = doc['bufferViews'][acc['bufferView']]
        offset = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
        assert acc['componentType'] == 5126 and 'byteStride' not in view
        return struct.unpack_from(f"<{acc['count'] * {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[acc['type']]}f", binary, offset)

    result = {}
    for clip in doc['animations']:
        times = read(clip['samplers'][0]['input'])
        channels = {}
        for channel in clip['channels']:
            sampler = clip['samplers'][channel['sampler']]
            target = channel['target']
            assert read(sampler['input']) == times and sampler.get('interpolation', 'LINEAR') == 'LINEAR'
            channels[doc['nodes'][target['node']]['name'] + '.' + target['path']] = read(sampler['output'])
        result[clip['name']] = {'times': times, 'tracks': channels}
    return result

if __name__ == '__main__':
    data = tracks(sys.argv[1])
    assert len(data) == 48
    for other in sys.argv[2:]:
        for name, clip in tracks(other).items():
            assert clip == data[name], name
    # Retain source Float32 samples exactly, without shipping the demo meshes.
    folder = Path(__file__).resolve().parents[2] / 'public/flyff-vagrant/animaciones'
    buf = bytearray()
    index = {}
    for name, clip in data.items():
        offsets = {}
        for channel, samples in clip['tracks'].items():
            offsets[channel] = len(buf)//4
            buf.extend(struct.pack(f'<{len(samples)}f', *samples))
        index[name] = {'times': clip['times'], 'tracks': offsets}
    (folder/'movimientos-fbb80a56.f32').write_bytes(buf)
    (folder/'alas.json').write_text(json.dumps(index, separators=(',', ':'))+'\n')
