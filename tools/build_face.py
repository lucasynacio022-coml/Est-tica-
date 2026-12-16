"""Gera os assets do retrato 3D do hero a partir de uma imagem com 4 etapas lado a lado.

Entrada: uma imagem com 4 painéis (antes, 3–7 dias, 14 dias, resultado final) separados
por faixas brancas, como a enviada pelo cliente. Saída em assets/face/:
  stage-0..3.webp  fotos alinhadas pelos pontos do rosto (e ampliadas 2x, se houver EDSR)
  depth.png        mapa de profundidade 16 bits (R = byte alto, G = byte baixo)
  points.json      pontos de aplicação (testa, glabela, pés de galinha) em coordenadas UV

Dependências: pip install mediapipe opencv-contrib-python-headless scipy pillow
Modelo de pontos faciais: face_landmarker.task (Google MediaPipe).
Ampliação opcional: EDSR_x2.pb (Saafke/EDSR_Tensorflow), lida pelo OpenCV 4.x (dnn_superres).

Uso: python3 tools/build_face.py entrada.png face_landmarker.task [EDSR_x2.pb]
"""
import json
import sys
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np
from PIL import Image
from scipy.interpolate import griddata
from scipy.spatial import ConvexHull

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'face'
LABEL_CUT = 0.89      # fração da altura acima das etiquetas "Antes do Botox" etc.
DEPTH_GRID = (160, 286)
STABLE = [33, 133, 362, 263, 168, 6, 197, 195, 5, 4, 1, 10, 152, 234, 454, 93, 323, 132, 361, 58, 288, 172, 397]


def find_panels(img):
    g = np.asarray(img.convert('L')).astype(float)
    h = int(g.shape[0] * 0.8)
    white = (g[:h].mean(0) > 235) & (g[:h].std(0) < 12)
    cols, panels, start = np.where(white)[0], [], 0
    for c in np.split(cols, np.where(np.diff(cols) > 1)[0] + 1):
        if len(c):
            panels.append((start, int(c[0])))
            start = int(c[-1]) + 1
    panels.append((start, g.shape[1]))
    assert len(panels) == 4, f'esperava 4 painéis, achei {len(panels)}'
    return panels


def landmarks(det, rgb):
    r = det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)))
    h, w = rgb.shape[:2]
    return np.array([[p.x * w, p.y * h, p.z * w] for p in r.face_landmarks[0]])


def nblur(a, mask, s):
    num = cv2.GaussianBlur(a * mask, (0, 0), s)
    den = cv2.GaussianBlur(mask.astype(float), (0, 0), s)
    return num / np.maximum(den, 1e-6)


def build_depth(L, W, H):
    L = L[:468]
    x, y, z = L[:, 0], L[:, 1], -L[:, 2]
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    hull = ConvexHull(L[:, :2])
    inside = np.zeros((H, W), np.uint8)
    cv2.fillPoly(inside, [L[hull.vertices, :2].astype(np.int32)], 1)
    dface = griddata(L[:, :2], z, (xx, yy), method='linear')
    m = ~np.isnan(dface)
    df0 = np.where(m, dface, 0)
    cx, fw = np.mean(x[[234, 454]]), (x[454] - x[234]) / 2
    A = fw * 1.05
    relief = np.where(m, df0 - nblur(df0, m, 0.35 * fw), 0)
    dist = cv2.distanceTransform(inside, cv2.DIST_L2, 5)
    wgt = np.clip(dist / (0.22 * fw), 0, 1)
    wgt = wgt * wgt * (3 - 2 * wgt)
    relief = cv2.GaussianBlur(np.clip(relief * wgt, -0.06 * A, 0.40 * A), (0, 0), 9)
    top, chin = y[10], y[152]
    fh = chin - top
    ell = np.sqrt(np.clip(1 - ((xx - cx) / (fw * 1.38)) ** 2 - ((yy - (top + 0.40 * fh)) / (fh * 0.86)) ** 2, 0, 1))
    neck = 0.55 * np.sqrt(np.clip(1 - ((xx - cx) / (fw * 0.75)) ** 2, 0, 1))
    t = np.clip((yy - (chin - 0.02 * fh)) / (0.10 * fh), 0, 1)
    t = t * t * (3 - 2 * t)
    base = cv2.GaussianBlur(np.maximum(ell, neck * t), (0, 0), 10)
    depth = np.clip(base + relief / A, 0, None)
    return depth / depth.max()


def injection_points(L, W, H):
    fw = (L[454, 0] - L[234, 0]) / 2
    uv = lambda px, py: [round(float(px) / W, 4), round(float(py) / H, 4)]
    pts = [[0.27, 0.262], [0.38, 0.245], [0.49, 0.238], [0.60, 0.245], [0.71, 0.262]]  # testa
    pts.append([0.487, 0.335])                                                      # glabela
    pts.append(uv(L[107, 0] + fw * 0.02, L[107, 1] - fw * 0.02))
    pts.append(uv(L[336, 0] - fw * 0.02, L[336, 1] - fw * 0.02))
    for idx, sgn in ((33, -1), (263, 1)):                                          # pés de galinha
        for dy in (-0.11, 0.0, 0.11):
            pts.append(uv(L[idx, 0] + sgn * fw * 0.13, L[idx, 1] + dy * fw))
    return pts


def main(src, task, edsr=None):
    img = Image.open(src).convert('RGB')
    H = int(img.height * LABEL_CUT)
    panels = [np.asarray(img)[:H, a:b] for a, b in find_panels(img)]
    W = min(p.shape[1] for p in panels)
    det = mp.tasks.vision.FaceLandmarker.create_from_options(mp.tasks.vision.FaceLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=task), num_faces=1))
    lms = [landmarks(det, p) for p in panels]

    aligned, lmA = [], []
    for p, L in zip(panels, lms):
        M, _ = cv2.estimateAffinePartial2D(L[STABLE, :2], lms[0][STABLE, :2], method=cv2.LMEDS)
        s = np.hypot(M[0, 0], M[1, 0])
        aligned.append(cv2.warpAffine(p, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE))
        lmA.append(np.c_[L[:, :2] @ M[:, :2].T + M[:, 2], L[:, 2] * s])
    L = np.mean(lmA, axis=0)

    scale = 1
    if edsr:
        sr = cv2.dnn_superres.DnnSuperResImpl_create()
        sr.readModel(edsr)
        sr.setModel('edsr', 2)
        aligned = [sr.upsample(a[..., ::-1])[..., ::-1] for a in aligned]
        scale = 2

    OUT.mkdir(parents=True, exist_ok=True)
    for i, a in enumerate(aligned):
        Image.fromarray(a).save(OUT / f'stage-{i}.webp', quality=86, method=6)

    depth = build_depth(L * scale, W * scale, H * scale)
    q = np.round(cv2.resize(depth, DEPTH_GRID, interpolation=cv2.INTER_AREA) * 65535).astype(np.uint32)
    Image.fromarray(np.dstack([(q >> 8) & 255, q & 255, np.zeros_like(q)]).astype(np.uint8)).save(OUT / 'depth.png', optimize=True)
    json.dump(injection_points(L, W, H), open(OUT / 'points.json', 'w'))
    print('ok →', OUT)


if __name__ == '__main__':
    main(*sys.argv[1:])
