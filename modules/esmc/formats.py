"""Public reader and encoder for file-backed ESMC representations."""
import json
import numpy as np

PAGE_ROWS = 64


def write_array(workdir, key, value, dtype, files):
    value = np.asarray(value, dtype='<f2' if dtype == 'float16' else '<f4')
    if not np.isfinite(value).all():
        raise ValueError('ESMC saved dtype cannot represent the returned finite values')
    pages = []
    for start in range(0, value.shape[0], PAGE_ROWS):
        page = value[start:start + PAGE_ROWS]
        name = f'{key}-{start}.bin'
        with (workdir / name).open('wb') as stream:
            stream.write(page.tobytes(order='C'))
        files[name] = name
        pages.append({'file': name, 'start': start, 'rows': len(page)})
    return {'shape': list(value.shape), 'dtype': dtype, 'byte_order': 'little', 'pages': pages}


def read_manifest(package):
    with package.open(package.entry) as stream:
        return json.load(stream)


def read_page(package, descriptor, page):
    """Read at most 64 matrix rows or vector components from package streams."""
    spec = descriptor['pages'][page]
    dtype = '<f2' if descriptor['dtype'] == 'float16' else '<f4'
    shape = (spec['rows'], *descriptor['shape'][1:])
    with package.open(spec['file']) as stream:
        content = stream.read()
    return np.frombuffer(content, dtype=dtype).reshape(shape)


def read_array(package, descriptor):
    """Explicit convenience for consumers choosing to materialize a complete array."""
    return np.concatenate([read_page(package, descriptor, index) for index in range(len(descriptor['pages']))])
