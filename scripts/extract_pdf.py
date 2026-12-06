import json
import re
import unicodedata
from pathlib import Path
import pymupdf

PDF_PATH = Path(r"C:\Users\Usuario\Desktop\NutricionUPSO\RESUMEN FINAL 2026 NUTRICION & ENFERMERIA.pdf")
OUT_PATH = Path(r"C:\Users\Usuario\Desktop\NutricionUPSO\src\data\unidades.json")

UNITS_META = [
    {
        "id": "1",
        "numero": "Unidad 1",
        "titulo": "Fundamentos de la nutrición y contexto argentino",
        "color": "#7A1C33",
        "cover_page": 4,
        "start_page": 5,
        "end_page": 16,
    },
    {
        "id": "2",
        "numero": "Unidad 2",
        "titulo": "Los nutrientes desde la visión del cuidado enfermero",
        "color": "#0F5C58",
        "cover_page": 17,
        "start_page": 18,
        "end_page": 29,
    },
    {
        "id": "3A",
        "numero": "Unidad 3A",
        "titulo": "Ciclo vital: lactancia materna y sucedáneos",
        "color": "#145389",
        "cover_page": 30,
        "start_page": 31,
        "end_page": 41,
    },
    {
        "id": "3B",
        "numero": "Unidad 3B",
        "titulo": "Ciclo vital: alimentación complementaria y persona adulta mayor",
        "color": "#5A3380",
        "cover_page": 42,
        "start_page": 43,
        "end_page": 57,
    },
    {
        "id": "4",
        "numero": "Unidad 4",
        "titulo": "Entornos alimentarios y enfermedades crónicas no transmisibles",
        "color": "#B85A0A",
        "cover_page": 58,
        "start_page": 59,
        "end_page": 78,
    },
    {
        "id": "5",
        "numero": "Unidad 5",
        "titulo": "Valoración del estado nutricional y laboratorio nutricional",
        "color": "#1E5C2E",
        "cover_page": 79,
        "start_page": 80,
        "end_page": 110,
    },
    {
        "id": "6",
        "numero": "Unidad 6",
        "titulo": "Políticas públicas de alimentación y nutrición",
        "color": "#9B1C54",
        "cover_page": 111,
        "start_page": 112,
        "end_page": 118,
    },
    {
        "id": "7",
        "numero": "Unidad 7",
        "titulo": "Entorno social y biopsicosocial de la conducta alimentaria",
        "color": "#253F9C",
        "cover_page": 119,
        "start_page": 120,
        "end_page": 128,
    },
]

CALLOUT_PREFIXES = [
    ("Para entender.", "entender"),
    ("Por qué importa.", "importa"),
    ("Idea central.", "central"),
    ("Lo que hay que retener.", "retener"),
    ("Del niño a la persona mayor.", "etapa"),
]


def slugify(text: str) -> str:
    norm = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    norm = re.sub(r"[^a-zA-Z0-9]+", "-", norm.lower()).strip("-")
    return norm[:60]


def clean_spaces(text: str) -> str:
    text = text.replace("\u00a0", " ")
    text = re.sub(r"[ \t]+", " ", text)
    return text.strip()


def join_lines_smart(lines: list[str]) -> str:
    if not lines:
        return ""
    res = clean_spaces(lines[0])
    for nxt in lines[1:]:
        nxt = clean_spaces(nxt)
        if not nxt:
            continue
        if res.endswith("-") and not res.endswith(" -"):
            # Keep hyphen in compound words like omega-3, intestino-cerebro, materno-infantil
            res = res + nxt
        else:
            res = res + " " + nxt
    return res


def extract_page_geometry(page: pymupdf.Page):
    """Detect table regions, row boundaries, and large bordered boxes on a page."""
    drawings = page.get_drawings()
    dark_rects = []
    hlines = []
    large_boxes = []
    callout_line_rects = []

    for d in drawings:
        r = d["rect"]
        fill = d.get("fill")
        if not fill:
            continue
        b = sum(fill) / 3.0

        # Table header cell rects
        if 48 <= r.x0 <= 535 and 48 <= r.x1 <= 535 and 18 <= r.height <= 55 and r.width >= 30 and b < 0.45 and 55 < r.y0 < 785:
            dark_rects.append(r)

        # Horizontal lines for table rows
        if 48 <= r.x0 <= 55 and r.width >= 30 and 0.2 <= r.height <= 1.5 and 58 < r.y0 < 785:
            hlines.append((round(r.y0, 2), round(r.x0, 2), round(b, 2)))

        # Large framed boxes (Ideas clave, Para recordar, Signos de alarma)
        if 42 <= r.x0 <= 48 and r.width > 420 and r.height > 40 and 58 < r.y0 < 785 and b > 0.85:
            large_boxes.append((r.x0, r.y0, r.x1, r.y1))

        # Callout line background strips (x0 ~ 66, x1 ~ 539)
        if 63 <= r.x0 <= 69 and r.width > 430 and 12 <= r.height <= 26 and 58 < r.y0 < 785 and b > 0.85:
            callout_line_rects.append((r.y0, r.y1))

    # Build table headers
    dark_rects.sort(key=lambda r: (round(r.y0, 1), r.x0))
    groups = []
    for r in dark_rects:
        if not groups or abs(r.y0 - groups[-1][0].y0) > 4:
            groups.append([r])
        else:
            groups[-1].append(r)

    hlines = sorted(set(hlines))
    tables = []
    valid_headers = []
    for grp in groups:
        grp.sort(key=lambda r: r.x0)
        cols = []
        for r in grp:
            if r.height < 18:
                continue
            if not cols or r.x0 >= cols[-1][1] - 2:
                cols.append([r.x0, r.x1, r.y0, r.y1])
            else:
                cols[-1][1] = max(cols[-1][1], r.x1)
                cols[-1][2] = min(cols[-1][2], r.y0)
                cols[-1][3] = max(cols[-1][3], r.y1)
        if len(cols) >= 2 and (cols[-1][1] - cols[0][0]) > 300:
            valid_headers.append(cols)

    for idx, cols in enumerate(valid_headers):
        hy0 = min(c[2] for c in cols)
        hy1 = max(c[3] for c in cols)
        next_hy0 = min(c[2] for c in valid_headers[idx + 1]) if idx + 1 < len(valid_headers) else 782.0
        tlines = [hl for hl in hlines if hy1 + 1.0 < hl[0] < next_hy0 - 1.0]

        # Find end of table: either the first accent end-line (x0 < 50.2) or last line
        end_markers = [hl for hl in tlines if hl[1] < 50.2]
        if end_markers:
            # First end_marker closes this table
            end_y = end_markers[0][0]
            row_bottoms = [hl[0] for hl in tlines if hl[0] <= end_y + 0.1]
        elif tlines:
            end_y = tlines[-1][0]
            row_bottoms = [hl[0] for hl in tlines]
        else:
            end_y = hy1 + 1.5
            row_bottoms = []

        # Deduplicate close row_bottoms
        dedup_bottoms = []
        for yb in row_bottoms:
            if not dedup_bottoms or yb - dedup_bottoms[-1] > 4.0:
                dedup_bottoms.append(yb)

        tables.append({
            "hy0": hy0,
            "hy1": hy1,
            "end_y": end_y,
            "cols": [(c[0], c[1]) for c in cols],
            "row_bottoms": dedup_bottoms,
        })

    return tables, large_boxes


def extract_table_cells(page: pymupdf.Page, tdef: dict):
    """Extract header names and rows of strings for a detected table."""
    cols = tdef["cols"]
    n_cols = len(cols)

    def get_col_idx(cx: float) -> int:
        best = 0
        best_dist = 1e9
        for idx, (x0, x1) in enumerate(cols):
            if x0 - 3 <= cx <= x1 + 3:
                return idx
            mid = (x0 + x1) / 2.0
            if abs(cx - mid) < best_dist:
                best_dist = abs(cx - mid)
                best = idx
        return best

    words = page.get_text("words")  # (x0, y0, x1, y1, word, block_no, line_no, word_no)
    # Filter out margin words
    words = [w for w in words if w[0] < 535 and 55 < w[1] < 782]

    def read_band(y_top: float, y_bot: float) -> list[str]:
        cell_words = [[] for _ in range(n_cols)]
        for w in words:
            wy = (w[1] + w[3]) / 2.0
            if y_top - 1.5 <= wy <= y_bot + 1.5:
                wx_start = w[0] + 2.0
                cidx = get_col_idx(wx_start)
                cell_words[cidx].append(w)
        out = []
        for cwords in cell_words:
            if not cwords:
                out.append("")
                continue
            # Group into visual lines by y0
            cwords.sort(key=lambda w: (round(w[1] / 3.0), w[0]))
            lines = []
            cur_y = None
            cur_line = []
            for w in cwords:
                if cur_y is None or abs(w[1] - cur_y) > 4.5:
                    if cur_line:
                        cur_line.sort(key=lambda x: x[0])
                        lines.append(" ".join(x[4] for x in cur_line))
                    cur_y = w[1]
                    cur_line = [w]
                else:
                    cur_line.append(w)
            if cur_line:
                cur_line.sort(key=lambda x: x[0])
                lines.append(" ".join(x[4] for x in cur_line))
            out.append(join_lines_smart(lines))
        return out

    headers = read_band(tdef["hy0"], tdef["hy1"])
    rows = []
    prev_y = tdef["hy1"]
    for yb in tdef["row_bottoms"]:
        row = read_band(prev_y, yb)
        if any(cell.strip() for cell in row):
            rows.append(row)
        prev_y = yb
    return {"columnas": headers, "filas": rows}


def extract_cover_objectives(page: pymupdf.Page) -> list[str]:
    d = page.get_text("dict")
    items = []
    cur = []
    in_list = False
    for b in d["blocks"]:
        if b["type"] != 0:
            continue
        for l in b["lines"]:
            txt = clean_spaces("".join(s["text"] for s in l["spans"]))
            if not txt:
                continue
            if "En esta unidad vas a aprender" in txt:
                in_list = True
                continue
            if not in_list:
                continue
            if l["bbox"][1] > 760 or l["bbox"][0] > 535:
                continue
            if re.match(r"^\d+\.$", txt):
                if cur:
                    items.append(join_lines_smart(cur))
                    cur = []
            elif re.match(r"^\d+\.\s+", txt):
                if cur:
                    items.append(join_lines_smart(cur))
                    cur = []
                cur.append(re.sub(r"^\d+\.\s+", "", txt))
            else:
                cur.append(txt)
    if cur:
        items.append(join_lines_smart(cur))
    return items


def extract_introduccion(doc: pymupdf.Document) -> dict:
    p = doc[1]  # Page 2
    d = p.get_text("dict")
    titulo = ""
    parrafos = []
    nota = []
    cur_main = []
    cur_nota = []
    nota_groups = []
    in_nota = False
    prev_y1 = None
    for b in d["blocks"]:
        if b["type"] != 0:
            continue
        for l in b["lines"]:
            y0, y1 = l["bbox"][1], l["bbox"][3]
            x0 = l["bbox"][0]
            if y0 < 58 or y0 > 775 or x0 > 535:
                continue
            txt = clean_spaces("".join(s["text"] for s in l["spans"]))
            if not txt:
                continue
            sz = max((s["size"] for s in l["spans"] if s["text"].strip()), default=0)
            if sz >= 15:
                titulo = txt
                continue
            if "N O T A I M P O R T A N T E" in txt or "NOTA IMPORTANTE" in txt:
                in_nota = True
                prev_y1 = y1
                continue
            if in_nota:
                if prev_y1 is not None and y0 - prev_y1 > 8.5 and cur_nota:
                    nota_groups.append(join_lines_smart(cur_nota))
                    cur_nota = []
                cur_nota.append(txt)
                prev_y1 = y1
            else:
                cur_main.append(txt)
    if cur_main:
        parrafos.append(join_lines_smart(cur_main))
    if cur_nota:
        nota_groups.append(join_lines_smart(cur_nota))
    nota = nota_groups
    return {"titulo": titulo, "parrafos": parrafos, "notaImportante": nota}


def table_to_text(t: dict) -> str:
    cols = t["columnas"]
    lines = [" | ".join(cols)]
    for row in t["filas"]:
        pairs = [f"{cols[i]}: {row[i]}" if i < len(cols) and cols[i] else row[i] for i in range(len(row))]
        lines.append("- " + " — ".join(p for p in pairs if p))
    return "\n".join(lines)


def parse_unit(doc: pymupdf.Document, meta: dict) -> dict:
    objetivos = extract_cover_objectives(doc[meta["cover_page"] - 1])

    # Collect linear stream of events across pages start_page..end_page
    # Events: heading_1, heading_2, box_large, line, table
    events = []

    for pno in range(meta["start_page"], meta["end_page"] + 1):
        page = doc[pno - 1]
        tables_geom, large_boxes = extract_page_geometry(page)
        extracted_tables = [
            {
                "page": pno,
                "hy0": tg["hy0"],
                "end_y": tg["end_y"],
                "data": extract_table_cells(page, tg),
            }
            for tg in tables_geom
        ]

        # Collect text lines outside headers, footers, margin, and tables
        d = page.get_text("dict")
        page_items = []
        for tb in extracted_tables:
            page_items.append({"kind": "table", "y0": tb["hy0"], "page": pno, "table": tb["data"]})

        # Track lines inside large boxes separately
        box_lines = {i: [] for i in range(len(large_boxes))}

        for b in d["blocks"]:
            if b["type"] != 0:
                continue
            for l in b["lines"]:
                x0, y0, x1, y1 = l["bbox"]
                if y0 < 56 or y0 > 778 or x0 > 532:
                    continue
                # Skip unit banner on first content page
                spans_nonempty = [s for s in l["spans"] if s["text"].strip()]
                if not spans_nonempty:
                    continue
                max_sz = max(s["size"] for s in spans_nonempty)
                if pno == meta["start_page"] and y0 < 120 and max_sz >= 15.0:
                    continue
                # Skip if inside any table bbox
                cy = (y0 + y1) / 2.0
                in_table = False
                for tg in tables_geom:
                    if tg["hy0"] - 2.0 <= cy <= tg["end_y"] + 2.0 and x0 >= 48 and x1 <= 535:
                        in_table = True
                        break
                if in_table:
                    continue

                raw_txt = "".join(s["text"] for s in l["spans"])
                txt = clean_spaces(raw_txt.replace("\uf0b7", "•"))
                if not txt:
                    continue

                # Check if inside a large box
                in_box_idx = None
                for bidx, (bx0, by0, bx1, by1) in enumerate(large_boxes):
                    if by0 - 2 <= cy <= by1 + 2 and bx0 - 2 <= x0 <= bx1 + 2:
                        in_box_idx = bidx
                        break

                first_font = spans_nonempty[0]["font"]
                is_bold_start = "Bold" in first_font
                first_color = spans_nonempty[0]["color"]

                if in_box_idx is not None:
                    box_lines[in_box_idx].append({
                        "y0": y0,
                        "x0": x0,
                        "txt": txt,
                        "sz": round(max_sz, 1),
                        "bold": is_bold_start,
                        "spans": spans_nonempty,
                    })
                    continue

                # Detect red/note lines like "Los valores de IMC de la primera columna..."
                page_items.append({
                    "kind": "line",
                    "y0": y0,
                    "y1": y1,
                    "x0": x0,
                    "txt": txt,
                    "sz": round(max_sz, 1),
                    "font": first_font,
                    "bold": is_bold_start,
                    "color": first_color,
                    "spans": spans_nonempty,
                })

        for bidx, (bx0, by0, bx1, by1) in enumerate(large_boxes):
            if box_lines[bidx]:
                page_items.append({
                    "kind": "large_box",
                    "y0": by0,
                    "page": pno,
                    "lines": sorted(box_lines[bidx], key=lambda item: (item["y0"], item["x0"])),
                })

        page_items.sort(key=lambda item: (item["y0"], item.get("x0", 0)))
        events.extend([(pno, it) for it in page_items])

    # Merge multi-page tables: if a table has no rows (header only) or continues on next page with identical columns
    merged_events = []
    for pno, it in events:
        if it["kind"] == "table" and merged_events:
            # Look back skipping nothing unless there are only empty/zero items between them
            prev_pno, prev_it = merged_events[-1]
            if prev_it["kind"] == "table" and prev_it["table"]["columnas"] == it["table"]["columnas"]:
                prev_it["table"]["filas"].extend(it["table"]["filas"])
                continue
        merged_events.append((pno, it))

    # Helper to parse a large box into {titulo, items, texto}
    def parse_large_box(blines: list[dict]) -> dict:
        title = ""
        items = []
        cur_item = []
        for idx, bl in enumerate(blines):
            t = bl["txt"]
            if idx == 0 and bl["bold"] and not t.startswith("•"):
                title = t
                continue
            if t.startswith("•"):
                if cur_item:
                    items.append(join_lines_smart(cur_item))
                    cur_item = []
                cur_item.append(t.lstrip("•").strip())
            else:
                cur_item.append(t)
        if cur_item:
            items.append(join_lines_smart(cur_item))
        return {"titulo": title, "items": items}

    # Build topics structure
    ideas_clave = []
    para_recordar = []
    cierre = ""

    # Group lines into paragraphs/lists/callouts/headings
    sections = []
    current_h1 = None
    current_topic = None

    def start_topic(titulo: str, tema_padre: str | None, es_subtema: bool, pno: int):
        nonlocal current_topic
        clean_title = titulo.strip("“”\"' ")
        tid = f"u{meta['id'].lower()}-{len(sections)+1}-{slugify(clean_title)}"
        current_topic = {
            "id": tid,
            "unidadId": meta["id"],
            "titulo": clean_title,
            "temaPadre": tema_padre,
            "esSubtema": es_subtema,
            "pages": set([pno]),
            "raw_items": [],
        }
        sections.append(current_topic)

    # First pass: stitch multi-line headings (sz ~ 14.0 or 16.0 or 12.5) and recognize Cierre de la unidad
    stitched = []
    i = 0
    while i < len(merged_events):
        pno, it = merged_events[i]
        if it["kind"] == "line":
            sz = it["sz"]
            # Check major heading (14.0 Cambria Bold, or 16.0 Cambria Bold like P50)
            if sz >= 13.8 and "Cambria" in it["font"] and it["bold"]:
                title_lines = [it["txt"]]
                j = i + 1
                while j < len(merged_events):
                    npno, nit = merged_events[j]
                    if npno == pno and nit["kind"] == "line" and nit["sz"] >= 13.8 and "Cambria" in nit["font"] and nit["bold"] and (nit["y0"] - it["y0"]) < 45:
                        title_lines.append(nit["txt"])
                        j += 1
                    else:
                        break
                stitched.append((pno, {"kind": "h1", "titulo": join_lines_smart(title_lines)}))
                i = j
                continue
            # Check subheading (12.5 Calibri Bold)
            if 12.3 <= sz <= 12.8 and "Calibri" in it["font"] and it["bold"]:
                title_lines = [it["txt"]]
                j = i + 1
                while j < len(merged_events):
                    npno, nit = merged_events[j]
                    if npno == pno and nit["kind"] == "line" and 12.3 <= nit["sz"] <= 12.8 and "Calibri" in nit["font"] and nit["bold"] and (nit["y0"] - it["y0"]) < 35:
                        title_lines.append(nit["txt"])
                        j += 1
                    else:
                        break
                stitched.append((pno, {"kind": "h2", "titulo": join_lines_smart(title_lines)}))
                i = j
                continue
        stitched.append((pno, it))
        i += 1

    # Distribute into unit-level boxes & topics
    in_cierre = False
    cierre_lines = []

    for pno, it in stitched:
        if it["kind"] == "large_box":
            parsed = parse_large_box(it["lines"])
            t_low = parsed["titulo"].lower()
            if "ideas clave" in t_low:
                ideas_clave.extend(parsed["items"])
                continue
            if "para recordar" in t_low:
                para_recordar.extend(parsed["items"])
                continue
            # Otherwise (e.g., Signos de alarma), keep inside current topic
            if current_topic:
                current_topic["pages"].add(pno)
                current_topic["raw_items"].append({"kind": "alarm_box", "box": parsed})
            continue

        if it["kind"] == "h1":
            in_cierre = False
            current_h1 = it["titulo"]
            start_topic(current_h1, None, False, pno)
            continue

        if it["kind"] == "h2":
            in_cierre = False
            # If current_topic was the h1 placeholder with zero content, convert or attach subtema
            if current_topic and current_topic["temaPadre"] is None and not current_topic["raw_items"]:
                # Reuse/remove empty parent topic so subtemas link to current_h1
                sections.pop()
            start_topic(it["titulo"], current_h1, True, pno)
            continue

        if it["kind"] == "table":
            if current_topic:
                current_topic["pages"].add(pno)
                current_topic["raw_items"].append(it)
            continue

        if it["kind"] == "line":
            txt = it["txt"]
            if txt.startswith("Cierre de la unidad."):
                in_cierre = True
                rest = txt[len("Cierre de la unidad."):].strip()
                if rest:
                    cierre_lines.append(rest)
                continue
            if in_cierre:
                cierre_lines.append(txt)
                continue

            if current_topic:
                current_topic["pages"].add(pno)
                current_topic["raw_items"].append(it)

    cierre = join_lines_smart(cierre_lines)

    # Convert each topic's raw_items into clean bloques, tablas, contenido, puntos_clave
    temas_out = []
    for sec in sections:
        bloques = []
        tablas = []
        raw = sec["raw_items"]

        # Group consecutive lines into paragraphs, bullet lists, numbered lists, or callout boxes
        idx = 0
        while idx < len(raw):
            item = raw[idx]
            if item["kind"] == "table":
                tablas.append(item["table"])
                idx += 1
                continue
            if item["kind"] == "alarm_box":
                b = item["box"]
                bloques.append({
                    "tipo": "caja",
                    "varianteCaja": "alarma",
                    "titulo": b["titulo"],
                    "items": b["items"],
                })
                idx += 1
                continue
            if item["kind"] == "line":
                txt = item["txt"]
                # Check callout box start
                callout_match = None
                for prefix, variant in CALLOUT_PREFIXES:
                    if txt.startswith(prefix):
                        callout_match = (prefix, variant)
                        break

                if callout_match:
                    prefix, variant = callout_match
                    c_lines = [txt[len(prefix):].strip()]
                    prev_y1 = item["y1"]
                    j = idx + 1
                    while j < len(raw) and raw[j]["kind"] == "line":
                        nxt = raw[j]
                        ntxt = nxt["txt"]
                        # Callout boxes are slightly indented (x0 >= 66)
                        if nxt["x0"] < 62 or any(ntxt.startswith(p) for p, _ in CALLOUT_PREFIXES) or ntxt.startswith("•") or re.match(r"^\d+\.\s", ntxt):
                            break
                        # If there's a large vertical gap and x0 drops, stop; otherwise callouts wrap inside same shaded box
                        if nxt["y0"] - prev_y1 > 20 and nxt["x0"] < 64:
                            break
                        c_lines.append(ntxt)
                        prev_y1 = nxt["y1"]
                        j += 1
                    bloques.append({
                        "tipo": "caja",
                        "varianteCaja": variant,
                        "titulo": prefix.rstrip("."),
                        "texto": join_lines_smart(c_lines),
                    })
                    idx = j
                    continue

                # Check bullet or numbered list
                if txt.startswith("•") or re.match(r"^\d+\.\s", txt):
                    is_num = bool(re.match(r"^\d+\.\s", txt))
                    items_list = []
                    cur_li = [re.sub(r"^(•|\d+\.)\s*", "", txt)]
                    prev_y1 = item["y1"]
                    j = idx + 1
                    while j < len(raw) and raw[j]["kind"] == "line":
                        nxt = raw[j]
                        ntxt = nxt["txt"]
                        if any(ntxt.startswith(p) for p, _ in CALLOUT_PREFIXES):
                            break
                        if ntxt.startswith("•") or re.match(r"^\d+\.\s", ntxt):
                            items_list.append(join_lines_smart(cur_li))
                            cur_li = [re.sub(r"^(•|\d+\.)\s*", "", ntxt)]
                            prev_y1 = nxt["y1"]
                            j += 1
                            continue
                        # Continuation of same list item if indented or close vertically without paragraph break
                        if nxt["x0"] >= 64 or (nxt["y0"] - prev_y1 <= 10 and not nxt["bold"]):
                            cur_li.append(ntxt)
                            prev_y1 = nxt["y1"]
                            j += 1
                            continue
                        break
                    if cur_li:
                        items_list.append(join_lines_smart(cur_li))
                    bloques.append({
                        "tipo": "lista",
                        "titulo": "numbered" if is_num else "bullet",
                        "items": items_list,
                    })
                    idx = j
                    continue

                # Regular paragraph: accumulate lines until paragraph break (y gap > 9 or next starts with callout/bullet/bold-lead after gap)
                p_lines = [txt]
                prev_y1 = item["y1"]
                j = idx + 1
                while j < len(raw) and raw[j]["kind"] == "line":
                    nxt = raw[j]
                    ntxt = nxt["txt"]
                    if any(ntxt.startswith(p) for p, _ in CALLOUT_PREFIXES) or ntxt.startswith("•") or re.match(r"^\d+\.\s", ntxt):
                        break
                    gap = nxt["y0"] - prev_y1
                    # New paragraph if vertical gap > 8pt (or negative gap meaning page break where prev ended with period)
                    if gap > 8.5 or (gap < -100 and p_lines[-1].endswith((".", ":", "!", "?"))):
                        break
                    # Also break if this line starts with a bold lead-in label like "Funciones." after a sentence period
                    if gap > 5.0 and nxt["bold"] and re.match(r"^[A-ZÁÉÍÓÚÑ][^.]{2,45}\.", ntxt) and p_lines[-1].endswith("."):
                        break
                    p_lines.append(ntxt)
                    prev_y1 = nxt["y1"]
                    j += 1

                bloques.append({
                    "tipo": "parrafo",
                    "texto": join_lines_smart(p_lines),
                })
                idx = j

        # Build clean plain-text contenido for search and AI context
        text_parts = []
        for b in bloques:
            if b["tipo"] == "parrafo":
                text_parts.append(b["texto"])
            elif b["tipo"] == "lista":
                text_parts.append("\n".join(f"• {it}" for it in b["items"]))
            elif b["tipo"] == "caja":
                if b.get("items"):
                    text_parts.append(f"[{b['titulo']}]\n" + "\n".join(f"• {it}" for it in b["items"]))
                else:
                    text_parts.append(f"[{b['titulo']}] {b['texto']}")
        for t in tablas:
            text_parts.append(table_to_text(t))
        contenido = "\n\n".join(p for p in text_parts if p.strip())

        # Build puntos_clave from callout boxes, bold clinical leads, and high-signal sentences
        puntos_clave = []
        for b in bloques:
            if b["tipo"] == "caja":
                if b.get("items"):
                    puntos_clave.extend(b["items"][:4])
                elif b.get("texto"):
                    # Keep concise core sentences from Idea central / Lo que hay que retener / Para entender / Por qué importa
                    sentences = re.split(r"(?<=[.!?])\s+", b["texto"])
                    summary = " ".join(sentences[:2]).strip()
                    if summary:
                        puntos_clave.append(f"{b['titulo']}: {summary}")
            elif b["tipo"] == "lista":
                for it in b["items"]:
                    # Capture "Rol de enfermería" or concise lead-ins
                    if any(k in it.lower() for k in ["rol de enfermería", "alarma", "advertencia", "alerta", "recomendación", "meta", "criterio"]):
                        puntos_clave.append(it)
            elif b["tipo"] == "parrafo":
                txt = b["texto"]
                for marker in ["Rol de enfermería.", "Rol de enfermería:", "Alerta:", "Advertencia:", "Recomendación.", "Signos de alarma:"]:
                    if marker in txt:
                        pos = txt.find(marker)
                        snippet = txt[pos:]
                        sents = re.split(r"(?<=[.!?])\s+", snippet)
                        puntos_clave.append(" ".join(sents[:2]).strip())

        # Fallback: if no puntos_clave extracted, take first bullets, or key sentences from paragraphs, or key rows from tables
        if not puntos_clave:
            for b in bloques:
                if b["tipo"] == "lista" and b["items"]:
                    puntos_clave.extend(b["items"][:3])
                    break
        if not puntos_clave:
            for b in bloques:
                if b["tipo"] == "parrafo" and b["texto"]:
                    sents = re.split(r"(?<=[.!?])\s+", b["texto"])
                    puntos_clave.append(" ".join(sents[:2]).strip())
                    if len(puntos_clave) >= 2:
                        break
        if not puntos_clave and tablas:
            t0 = tablas[0]
            for row in t0["filas"][:4]:
                if len(row) >= 2 and row[0] and row[1]:
                    puntos_clave.append(f"{row[0]}: {row[1]}")
                elif row and row[0]:
                    puntos_clave.append(row[0])

        # Deduplicate preserving order
        seen_pk = set()
        dedup_pk = []
        for pk in puntos_clave:
            pk_clean = clean_spaces(pk)
            if pk_clean and pk_clean not in seen_pk:
                seen_pk.add(pk_clean)
                dedup_pk.append(pk_clean)

        sorted_pages = sorted(sec["pages"])
        paginas_str = str(sorted_pages[0]) if len(sorted_pages) == 1 else f"{sorted_pages[0]}–{sorted_pages[-1]}"

        temas_out.append({
            "id": sec["id"],
            "unidadId": sec["unidadId"],
            "titulo": sec["titulo"],
            "temaPadre": sec["temaPadre"],
            "esSubtema": sec["esSubtema"],
            "paginas": paginas_str,
            "contenido": contenido,
            "puntos_clave": dedup_pk[:6],
            "bloques": bloques,
            "tablas": tablas,
        })

    return {
        "id": meta["id"],
        "numero": meta["numero"],
        "titulo": meta["titulo"],
        "color": meta["color"],
        "objetivos": objetivos,
        "ideas_clave": ideas_clave,
        "para_recordar": para_recordar,
        "cierre": cierre,
        "temas": temas_out,
    }


def main():
    doc = pymupdf.open(PDF_PATH)
    intro = extract_introduccion(doc)
    unidades = [parse_unit(doc, meta) for meta in UNITS_META]

    data = {
        "materia": "Nutrición",
        "carrera": "Carrera de Enfermería — UPSO",
        "ciclo": "2026",
        "profesores": {
            "titular": "Esteban Gonzalez Martinez",
            "auxiliar": "Daniela Cardillo",
        },
        "introduccion": intro,
        "unidades": unidades,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    total_temas = sum(len(u["temas"]) for u in unidades)
    total_tablas = sum(sum(len(t["tablas"]) for t in u["temas"]) for u in unidades)
    print(f"OK: {len(unidades)} unidades, {total_temas} temas/subtemas, {total_tablas} tablas -> {OUT_PATH}")
    for u in unidades:
        print(f"  {u['numero']}: {len(u['temas'])} temas | ideas={len(u['ideas_clave'])} | recordar={len(u['para_recordar'])} | obj={len(u['objetivos'])}")


if __name__ == "__main__":
    main()
