"""Models every piece and writes game/src/assets/kit.bin.   python -m modern.kit [names...]"""
import os, sys, time
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'game', 'src', 'assets', 'kit.bin.gz')
def job(n):
    from . import models; from .forge import Piece
    Piece.keys = []; r = models.build([n]); return r, list(Piece.keys)
if __name__ == '__main__':
    import numpy as np
    from . import models; from .forge import Piece, pack
    t = time.time(); names = sys.argv[1:] or list(models.M); K, all_ = [], {}
    with ProcessPoolExecutor(4) as ex:
        for r, keys in ex.map(job, names):
            m = np.array([K.index(k) if k in K else (K.append(k) or len(K) - 1) for k in keys])
            for n, (V, N, A, I, T) in r.items(): all_[n] = (V, N, A, m[I], T)
    Piece.keys = K
    if not sys.argv[1:]: print('kit.bin', pack(all_, OUT) // 1024, 'KB')
    print(len(all_), 'meshes', round(time.time() - t), 's'); print('  '.join(f'{n}:{len(v[4])}' for n, v in all_.items())); print(K)
