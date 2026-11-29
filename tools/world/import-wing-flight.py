"""Extract animation tracks only from FlyffGro-U-3/Animaciones-de-alas- (4b085e5)."""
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
    assert list(data) == ['IdleAlas', 'Despegue', 'Vuelo', 'Flotar']
    for other in sys.argv[2:]:
        assert tracks(other) == data, 'Animation variant does not match'
    # Short decimal representation keeps all source samples to subpixel precision.
    def compact(value):
        if isinstance(value, dict):
            return {k: compact(v) for k,v in value.items()}
        return [round(n, 7) for n in value]
    out = Path(__file__).resolve().parents[2] / 'public/flyff-vagrant/animaciones/alas.json'
    out.write_text(json.dumps(compact(data), separators=(',', ':')) + '\n')
