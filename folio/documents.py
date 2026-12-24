"""File readers. Page positions always refer to the original 1-based sequence."""
import io
import os
import shutil
import struct
import subprocess
import tempfile
import threading
import zipfile
from pathlib import Path

import olefile
import pdfplumber
import pypdfium2 as pdfium
from PIL import Image
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE

MAX_PAGES = 300
pdf_lock = threading.Lock()


def limited(count):
    if not 0 < count <= MAX_PAGES:
        raise ValueError("Choose a document with 1–300 pages or slides.")


def clean(text):
    return "\n".join(" ".join(x.split()) for x in text.splitlines() if x.strip())


def page(title, text="", notes="", boxes=None, ratio=1.778, background="#ffffff"):
    return dict(title=title[:150], text=clean(text), notes=clean(notes),
                boxes=boxes or [], ratio=ratio, background=background)


def pdf(path):
    pages = []
    with pdfplumber.open(path) as doc:
        limited(len(doc.pages))
        for p in doc.pages:
            text = clean(p.extract_text() or "")
            tables = p.extract_tables() if len(p.lines) + len(p.rects) < 1000 else []
            if tables:
                text += "\n" + "\n".join(" | ".join(cell or "" for cell in row)
                                         for table in tables for row in table)
            pages.append(page(text.strip().split("\n")[0] or f"Page {p.page_number}", text))
            p.close()
    return pages


def pdf_image(path, n):
    with pdf_lock, pdfium.PdfDocument(path) as doc:
        p = doc[n-1]
        bitmap = p.render(scale=1800 / max(p.get_size()))
        out = io.BytesIO()
        bitmap.to_pil().save(out, "PNG")
        return out.getvalue()


def rgb(color, default=None):
    try:
        return "#" + str(color.rgb)
    except (ValueError, AttributeError, TypeError):
        return default


def shapes(items, x=0, y=0, sx=1, sy=1):
    for s in items:
        left, top = x + sx*(s.left or 0), y + sy*(s.top or 0)
        w, h = sx*(s.width or 0), sy*(s.height or 0)
        if s.shape_type == MSO_SHAPE_TYPE.GROUP:
            xf = s._element.grpSpPr.xfrm
            dx, dy = w/max(1, xf.chExt.cx), h/max(1, xf.chExt.cy)
            yield from shapes(s.shapes, left-xf.chOff.x*dx, top-xf.chOff.y*dy, dx, dy)
        else:
            yield s, left, top, w, h


def equation(node):
    """Translate common Office Math structures. Ignore styling metadata."""
    tag = node.tag.rsplit("}",1)[-1]
    if tag.endswith("Pr"):
        return ""
    if tag == "t":
        return node.text or ""
    children = {c.tag.rsplit("}",1)[-1]:c for c in node}
    def group(name):
        return "{"+(equation(children[name]) if name in children else "")+"}"
    if tag == "f":
        return r"\frac"+group("num")+group("den")
    if tag in ("sSub","sSup","sSubSup"):
        return (group("e")+("_"+group("sub") if "sub" in children else "")
                +("^"+group("sup") if "sup" in children else ""))
    if tag == "rad":
        degree = group("deg")[1:-1]
        return r"\sqrt"+("["+degree+"]" if degree else "")+group("e")
    if tag == "d":
        return "("+group("e")+")"
    return "".join(equation(c) for c in node)


def pptx(path, assets):
    with zipfile.ZipFile(path) as z:
        if sum(f.file_size for f in z.infolist()) > 450_000_000:
            raise ValueError("The uncompressed presentation exceeds 450 MB.")
    deck = Presentation(str(path))
    limited(len(deck.slides))
    pages = []
    width, height = deck.slide_width, deck.slide_height
    for n, slide in enumerate(deck.slides, 1):
        heading = slide.shapes.title
        title = heading.text.strip() if heading is not None else ""
        boxes, lines = [], []
        for idx, (s, x, y, w, h) in enumerate(shapes(slide.shapes)):
            box = dict(x=x/width*100, y=y/height*100, w=w/width*100, h=h/height*100)
            try:
                box["bg"] = rgb(s.fill.fore_color)
            except (TypeError, AttributeError, ValueError):
                pass
            if s.has_table:
                rows = [[cell.text.strip() for cell in row.cells] for row in s.table.rows]
                box["rows"] = rows
                lines.extend(" | ".join(r) for r in rows)
            elif s.has_text_frame and s.text.strip():
                lines.append(s.text)
                first = next((r for p in s.text_frame.paragraphs for r in p.runs), None)
                big = bool(title and title == s.text.strip())
                size = first.font.size if first else None
                box.update(text=s.text, size=(size/width*100 if size else 4 if big else 2.4),
                           bold=big or bool(first and first.font.bold),
                           color=rgb(first.font.color) if first else None)
            elif s.shape_type == MSO_SHAPE_TYPE.PICTURE:
                try:
                    with Image.open(io.BytesIO(s.image.blob)) as pic:
                        pic.thumbnail((1600, 1600))
                        box["image"] = f"{n}-{idx}.png"
                        pic.convert("RGBA").save(assets / box["image"])
                except (OSError, ValueError, Image.DecompressionBombError):
                    pass
            boxes.append(box)
        # python-pptx skips native mathematical runs in normal text extraction.
        for math in slide._element.iter("{http://schemas.openxmlformats.org/officeDocument/2006/math}oMath"):
            expr = equation(math).strip()
            if expr:
                lines.append("$"+expr+"$")
        notes = slide.notes_slide.notes_text_frame if slide.has_notes_slide else None
        bg = "#ffffff"
        try:
            bg = rgb(slide.background.fill.fore_color, bg)
        except (ValueError, AttributeError, TypeError):
            pass
        pages.append(page(title or (lines[0] if lines else f"Slide {n}"),
                          "\n".join(lines), notes.text if notes else "",
                          boxes, width/height, bg))
    return pages


def records(data):
    pos = 0
    while pos + 8 <= len(data):
        flags, t, length = struct.unpack_from("<HHI", data, pos)
        pos += 8
        if pos + length > len(data):
            return
        yield flags, t, data[pos:pos+length]
        pos += length


def legacy(path):
    # The most recent DocumentContainer holds the ordered SlideListWithText.
    with olefile.OleFileIO(str(path)) as file:
        stream = file.openstream("PowerPoint Document").read()
    slides = []
    for _, kind, document in records(stream):
        if kind != 1000:
            continue
        for flags, t, container in records(document):
            if t != 4080 or flags >> 4 != 0:
                continue
            slides = []
            for _, k, value in records(container):
                if k == 1011:
                    slides.append([])
                elif slides and k in (4000, 4008):
                    slides[-1].append(value.decode("utf-16-le" if k == 4000 else "cp1252",
                                                    errors="replace").strip("\0\r\n"))
    if not any(slides):
        raise ValueError("Could not read this older PPT. Save it as PPTX or install LibreOffice.")
    limited(len(slides))
    return [page((s[0] if s else "") or f"Slide {n}", "\n".join(s)) for n, s in enumerate(slides, 1)]


def extract(path):
    if path.suffix == ".pdf":
        return pdf(path), "pdf"
    if path.suffix == ".ppt":
        office = shutil.which("soffice") or os.getenv("FOLIO_SOFFICE")
        if office:
            with tempfile.TemporaryDirectory() as folder:
                profile = (Path(folder) / "profile").as_uri()
                subprocess.run([office, "-env:UserInstallation=" + profile, "--headless",
                                "--convert-to", "pptx", "--outdir", folder, str(path)],
                               check=True, timeout=120)
                return pptx(Path(folder) / (path.stem + ".pptx"), path.parent), "converted"
        return legacy(path), "outline"
    return pptx(path, path.parent), "layout"

