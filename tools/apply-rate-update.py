#!/usr/bin/env python3
"""Apply data/rate-update.xlsx to data/price-book.xlsx.

Only the changed cells are rewritten, so the rest of the workbook (styles, widths,
other columns) stays exactly as it was. Any bad value rejects the whole file.
"""
from __future__ import annotations

import datetime
import html
import os
import re
import sys
import zipfile
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
BOOK = ROOT / "data/price-book.xlsx"
UPDATE = ROOT / "data/rate-update.xlsx"
REPORT = ROOT / "data/rate-update-report.txt"
SHEET = "xl/worksheets/sheet1.xml"
STRINGS = "xl/sharedStrings.xml"
ALLOWED = ("PRODUCT NAME", "UNIT", "GST", "RATE", "MRP", "STD PKG")

ROW = re.compile(r"<row\b[^>]*?(?:/>|>.*?</row>)", re.S)
CELL = re.compile(r"<c\b[^>]*?(?:/>|>.*?</c>)", re.S)


class Rejected(Exception):
    pass


def norm(value) -> str:
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return re.sub(r"\s+", " ", str("" if value is None else value)).strip().upper()


def column_number(ref: str) -> int:
    number = 0
    for char in re.match(r"[A-Z]+", ref).group():
        number = number * 26 + ord(char) - 64
    return number


def column_letters(number: int) -> str:
    letters = ""
    while number:
        number, rest = divmod(number - 1, 26)
        letters = chr(65 + rest) + letters
    return letters


def attribute(tag: str, name: str) -> str:
    found = re.search(r'\s%s="([^"]*)"' % name, tag.split(">", 1)[0])
    return found.group(1) if found else ""


def cell_text(cell: str, strings: list[str]) -> str:
    kind = attribute(cell, "t")
    if kind == "inlineStr":
        return html.unescape("".join(re.findall(r"<t\b[^>]*>(.*?)</t>", cell, re.S)))
    value = re.search(r"<v>(.*?)</v>", cell, re.S)
    if not value:
        return ""
    if kind == "s":
        return strings[int(value.group(1))]
    return html.unescape(value.group(1))


def clean_value(column: str, value):
    """Return the value to store, or raise Rejected."""
    if isinstance(value, str):
        value = value.strip()
    if column in ("RATE", "MRP", "STD PKG"):
        text = str(value).replace(",", "").replace("₹", "").strip()
        try:
            number = float(text)
        except ValueError:
            raise Rejected(f"{column} me number chahiye, mila: {value!r}")
        if not 0 < number < 100_000_000:
            raise Rejected(f"{column} 0 se bada hona chahiye, mila: {value!r}")
        return int(number) if number.is_integer() else round(number, 2)
    if column == "GST":
        text = norm(value)
        if text == "STAX0" or re.fullmatch(r"GST(0|5|12|18|28|40)", text):
            return text
        try:
            number = float(text.replace("GST", "").replace("%", ""))
        except ValueError:
            raise Rejected(f"GST galat hai: {value!r}")
        if 0 < number < 1:
            number *= 100
        if round(number) not in (0, 5, 12, 18, 28, 40):
            raise Rejected(f"GST 0, 5, 12, 18, 28 ya 40 hona chahiye, mila: {value!r}")
        return f"GST{round(number)}"
    text = re.sub(r"[\x00-\x1f]", " ", str(value)).strip()
    if text.startswith(("#", "=")):
        raise Rejected(f"{column} me formula/error hai: {text!r}")
    return text


def read_update() -> tuple[list[str], list[dict]]:
    try:
        book = openpyxl.load_workbook(UPDATE, data_only=True, read_only=True)
        table = [list(row) for row in book.worksheets[0].iter_rows(values_only=True)]
        book.close()
    except Exception as error:
        raise Rejected(f"File khul nahi rahi. .xlsx file hi upload karein. ({error})")
    if len(table) < 2:
        raise Rejected("File me koi data row nahi hai.")
    header = [norm(cell) for cell in table[0]]
    if "CODE" not in header:
        raise Rejected("Pehli line me CODE column hona zaroori hai.")
    columns = [name for name in header if name and name not in ("CODE", "GROUP")]
    unknown = [name for name in columns if name not in ALLOWED]
    if unknown:
        raise Rejected("Ye column allowed nahi: " + ", ".join(unknown) + ". Allowed: " + ", ".join(ALLOWED))
    if not columns:
        raise Rejected("Badalne ke liye koi column nahi (jaise RATE, MRP).")
    if len(set(header) - {""}) != len([name for name in header if name]):
        raise Rejected("Koi column do baar likha hai.")

    lines, problems = [], []
    for number, row in enumerate(table[1:], start=2):
        record = {name: row[i] for i, name in enumerate(header) if name and i < len(row)}
        code = norm(record.get("CODE"))
        if not code:
            continue
        values = {}
        for name in columns:
            raw = record.get(name)
            if raw is None or str(raw).strip() == "":
                continue
            try:
                values[name] = clean_value(name, raw)
            except Rejected as error:
                problems.append(f"Line {number}, CODE {code}: {error}")
        lines.append({"code": code, "group": norm(record.get("GROUP")), "values": values})
    if problems:
        raise Rejected("\n".join(problems[:50]))
    if not lines:
        raise Rejected("Kisi line me CODE nahi mila.")
    return columns, lines


def apply(columns: list[str], lines: list[dict]) -> list[str]:
    with zipfile.ZipFile(BOOK) as archive:
        infos = archive.infolist()
        parts = {info.filename: archive.read(info.filename) for info in infos}
    sheet = parts[SHEET].decode("utf-8")
    shared_xml = parts[STRINGS].decode("utf-8")
    strings = [
        html.unescape("".join(re.findall(r"<t\b[^>]*>(.*?)</t>", re.sub(r"<rPh\b.*?</rPh>", "", item, flags=re.S), re.S)))
        for item in re.findall(r"<si>(.*?)</si>", shared_xml, re.S)
    ]

    rows = list(ROW.finditer(sheet))
    header = {norm(cell_text(c, strings)): column_number(attribute(c, "r")) for c in CELL.findall(rows[0].group())}
    missing_columns = [name for name in ["GROUP", "CODE", *columns] if name not in header]
    if missing_columns:
        raise Rejected("Price book me ye column nahi mile: " + ", ".join(missing_columns))

    def cells_of(row_xml: str) -> dict[int, str]:
        return {column_number(attribute(c, "r")): c for c in CELL.findall(row_xml)}

    wanted = {line["code"] for line in lines}
    by_code: dict[str, list[tuple[int, str]]] = {}
    for index, match in enumerate(rows[1:], start=1):
        cells = cells_of(match.group())
        code = norm(cell_text(cells.get(header["CODE"], ""), strings))
        if code in wanted:
            group = norm(cell_text(cells.get(header["GROUP"], ""), strings))
            by_code.setdefault(code, []).append((index, group))

    plan: dict[int, dict[str, object]] = {}
    not_found, unclear = [], []
    for line in lines:
        found = by_code.get(line["code"], [])
        if line["group"]:
            found = [item for item in found if item[1] == line["group"]]
        if not found:
            not_found.append(line["code"])
            continue
        if not line["group"] and len({group for _, group in found}) > 1:
            unclear.append(line["code"])
            continue
        for index, _ in found:
            for name, value in line["values"].items():
                previous = plan.setdefault(index, {}).get(name)
                if previous is not None and previous != value:
                    raise Rejected(f"CODE {line['code']} file me do baar hai, alag {name} ke saath.")
                plan[index][name] = value

    added: dict[str, int] = {}
    changed_rows: dict[int, str] = {}
    log, warnings = [], []
    cell_count = 0
    formula_replaced = False

    for index, values in plan.items():
        row_xml = rows[index].group()
        cells = cells_of(row_xml)
        row_number = attribute(row_xml, "r")
        code = cell_text(cells.get(header["CODE"], ""), strings)
        dirty = False
        for name, value in values.items():
            column = header[name]
            old_cell = cells.get(column, "")
            old = cell_text(old_cell, strings)
            if isinstance(value, str):
                if old == value:
                    continue
            else:
                try:
                    if float(old) == float(value):
                        continue
                except ValueError:
                    pass
            ref = f"{column_letters(column)}{row_number}"
            style = attribute(old_cell, "s")
            style = f' s="{style}"' if style else ""
            if isinstance(value, str):
                if value not in added:
                    added[value] = len(strings) + len(added)
                new_cell = f'<c r="{ref}"{style} t="s"><v>{added[value]}</v></c>'
            else:
                new_cell = f'<c r="{ref}"{style}><v>{value}</v></c>'
                if name in ("RATE", "MRP"):
                    try:
                        before = float(old)
                        if before > 0 and not 0.5 <= value / before <= 1.5:
                            warnings.append(f"{code} {name}: {old} -> {value}")
                    except ValueError:
                        pass
            formula_replaced = formula_replaced or "<f" in old_cell
            cells[column] = new_cell
            dirty = True
            cell_count += 1
            log.append(f"{code} | {name} | {old} -> {value}")
        if dirty:
            open_tag = row_xml[: row_xml.index(">") + 1].replace("/>", ">")
            open_tag = re.sub(r'\sspans="[^"]*"', "", open_tag)
            changed_rows[index] = open_tag + "".join(cells[k] for k in sorted(cells)) + "</row>"

    summary = [f"{len(changed_rows)} products me {cell_count} values badli."]
    if not_found:
        summary.append("Ye CODE price book me nahi mile (inme kuch nahi badla): " + ", ".join(not_found[:100]))
    if unclear:
        summary.append("Ye CODE ek se zyada brand me hain, GROUP column bharein (nahi badle): " + ", ".join(unclear[:100]))
    if warnings:
        summary.append("DHYAN DEIN - 50% se zyada badlav, ek baar check karein:\n  " + "\n  ".join(warnings[:50]))
    if not cell_count:
        if not_found or unclear:
            raise Rejected("\n".join(summary))
        return summary + ["Sab values pehle se yahi thin."]

    pieces, last = [], 0
    for index in sorted(changed_rows):
        pieces.append(sheet[last : rows[index].start()])
        pieces.append(changed_rows[index])
        last = rows[index].end()
    pieces.append(sheet[last:])
    parts[SHEET] = "".join(pieces).encode("utf-8")

    if added:
        items = "".join(f'<si><t xml:space="preserve">{html.escape(v, quote=False)}</t></si>' for v in added)
        shared_xml = shared_xml.replace("</sst>", items + "</sst>")
        shared_xml = re.sub(r'uniqueCount="\d+"', f'uniqueCount="{len(strings) + len(added)}"', shared_xml, count=1)
        parts[STRINGS] = shared_xml.encode("utf-8")

    if formula_replaced:  # Excel rebuilds the calculation chain on open.
        parts.pop("xl/calcChain.xml", None)
        for name in ("[Content_Types].xml", "xl/_rels/workbook.xml.rels"):
            parts[name] = re.sub(rb"<(?:Override|Relationship)\b[^>]*calcChain[^>]*/>", b"", parts[name])

    temporary = BOOK.with_suffix(".tmp")
    with zipfile.ZipFile(temporary, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for info in infos:
            if info.filename in parts:
                archive.writestr(info.filename, parts[info.filename], zipfile.ZIP_DEFLATED, 9)
    temporary.replace(BOOK)
    return summary + ["", "Badlav:"] + log[:2000]


def main() -> int:
    if not UPDATE.exists():
        print("No rate-update.xlsx; nothing to apply.")
        return 0
    failed = False
    try:
        result = ["UPDATE LAG GAYA"] + apply(*read_update())
    except Rejected as error:
        failed = True
        result = ["UPDATE NAHI LAGA - price book me kuch nahi badla. File theek karke dobara upload karein.", str(error)]
    now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5, minutes=30)))
    REPORT.write_text(f"{now:%d-%m-%Y %I:%M %p} IST\n" + "\n".join(result) + "\n", encoding="utf-8")
    UPDATE.unlink()
    print(REPORT.read_text(encoding="utf-8"))
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as handle:
            handle.write(f"failed={'true' if failed else 'false'}\n")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
