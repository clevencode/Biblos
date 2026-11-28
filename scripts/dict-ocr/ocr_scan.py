#!/usr/bin/env python3
"""
OCR do scan original do Diksyonè Kreyòl Vilsen com o motor do skaner (OneOCR).

Guarda, por página, TODAS as linhas com a sua caixa (sem decidir colunas):
a separação geométrica das colunas é feita depois em TypeScript
(scripts/dict-ocr/columns.ts), a partir destas caixas.

Uso:
  python scripts/dict-ocr/ocr_scan.py ^
    --images "C:\\Users\\Clevy\\Downloads\\vilsen-jp2" ^
    --out "C:\\Users\\Clevy\\Downloads\\vilsen-ocr" ^
    --skaner "C:\\Users\\Clevy\\Projects\\skaner" --resume
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
from pathlib import Path


def box(rect: dict) -> dict:
    xs = [rect["x1"], rect["x2"], rect["x3"], rect["x4"]]
    ys = [rect["y1"], rect["y2"], rect["y3"], rect["y4"]]
    return {
        "x1": round(min(xs), 1),
        "x2": round(max(xs), 1),
        "y1": round(min(ys), 1),
        "y2": round(max(ys), 1),
    }


def page_number(path: Path) -> int | None:
    m = re.search(r"_Page_(\d+)", path.stem) or re.search(r"(\d+)$", path.stem)
    return int(m.group(1)) if m else None


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--images", required=True, help="Pasta com AA00010738_Page_NNN.jp2")
    ap.add_argument("--out", required=True, help="Pasta de saída (page-NNN.json)")
    ap.add_argument("--skaner", default=r"C:\Users\Clevy\Projects\skaner")
    ap.add_argument("--start", type=int, default=1)
    ap.add_argument("--end", type=int, default=0)
    ap.add_argument("--resume", action="store_true", help="Saltar páginas já feitas")
    args = ap.parse_args()

    sys.path.insert(0, str(Path(args.skaner)))
    from PIL import Image  # noqa: E402
    from app.engine import OneOcrEngine, preprocess_for_ocr  # noqa: E402  (motor do skaner)

    images = sorted(
        (p for p in Path(args.images).rglob("*") if p.suffix.lower() in (".jp2", ".jpg", ".png", ".tif", ".tiff")),
        key=lambda p: page_number(p) or 0,
    )
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    eng = OneOcrEngine(Path(args.skaner) / "tools" / "oneocr").ensure()

    todo = [
        p for p in images
        if (n := page_number(p)) is not None
        and n >= args.start and (args.end <= 0 or n <= args.end)
        and not (args.resume and (out / f"page-{n:03d}.json").is_file())
    ]
    print(f"imagens: {len(images)} | a processar: {len(todo)} -> {out}", flush=True)
    t0 = time.time()
    for i, path in enumerate(todo, 1):
        n = page_number(path)
        with Image.open(path) as im:
            img = im.convert("RGB")
        result = eng.recognize_pil(preprocess_for_ocr(img))
        lines = [
            {"text": ln.get("text", ""), **box(ln["bounding_rect"])}
            for ln in result.get("lines", [])
            if ln.get("text", "").strip()
        ]
        payload = {"page": n, "width": img.width, "height": img.height, "lines": lines}
        (out / f"page-{n:03d}.json").write_text(
            json.dumps(payload, ensure_ascii=False), encoding="utf-8"
        )
        el = time.time() - t0
        print(f"[{i}/{len(todo)}] página {n}: {len(lines)} linhas | {el/60:.1f} min | ~{el/i*(len(todo)-i)/60:.1f} min restantes", flush=True)
    print("concluído", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
