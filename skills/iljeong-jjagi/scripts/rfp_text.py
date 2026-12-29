#!/usr/bin/env python3
"""제안요청서에서 글자를 뽑는다: .hwp .hwpx .pdf .docx .txt .md

  python3 rfp_text.py 제안요청서.hwp [결과.txt]

.hwp에는 olefile, .pdf에는 pdftotext(poppler)나 pypdf가 필요하다.
"""
import io, pathlib, re, shutil, struct, subprocess, sys, zipfile, zlib
import xml.etree.ElementTree as ET

LIMIT = 200 * 1024 * 1024
# 글자 하나 대신 8칸(16바이트)을 차지하는 한글 제어문자
WIDE = set(range(1, 10)) | {11, 12} | set(range(14, 24))


def tag(e):
    return e.tag.rsplit("}", 1)[-1]


def read(z, name):
    if z.getinfo(name).file_size > LIMIT:
        sys.exit("압축을 푼 크기가 너무 큽니다")
    raw = z.read(name)
    if b"<!DOCTYPE" in raw or b"<!ENTITY" in raw:
        sys.exit("DTD가 든 XML은 읽지 않습니다")
    return ET.fromstring(raw)


def xml_text(root, para, cell, row):
    """문단은 줄로, 표는 칸 사이를 ' | '로 뽑는다."""
    out = []

    def inline(e):
        buf = []
        for c in e:
            t = tag(c)
            if t == "tbl":
                if "".join(buf).strip():
                    out.append("".join(buf))
                buf.clear()
                walk(c)
            elif t == "t":
                buf.append("".join(c.itertext()))
            elif t in ("tab", "br", "lineBreak"):
                buf.append(" ")
            else:
                buf.append(inline(c))
        return "".join(buf)

    def walk(e):
        t = tag(e)
        if t == row:
            cells = []
            for c in e:
                if tag(c) == cell:
                    n = len(out)
                    walk(c)
                    cells.append(" / ".join(x.strip() for x in out[n:] if x.strip()))
                    del out[n:]
            out.append(" | ".join(cells))
        elif t == para:
            s = inline(e)
            if s.strip():
                out.append(s)
        else:
            for c in e:
                walk(c)

    walk(root)
    return "\n".join(out)


def hwpx(p):
    with zipfile.ZipFile(p) as z:
        names = [n for n in z.namelist() if re.fullmatch(r"Contents/section\d+\.xml", n)]
        names.sort(key=lambda n: int(re.search(r"\d+", n)[0]))
        return "\n".join(xml_text(read(z, n), "p", "tc", "tr") for n in names)


def docx(p):
    with zipfile.ZipFile(p) as z:
        return xml_text(read(z, "word/document.xml"), "p", "tc", "tr")


def para(b):
    out, i = [], 0
    while i + 1 < len(b):
        c = struct.unpack_from("<H", b, i)[0]
        if c in WIDE:
            if c == 9:
                out.append(" ")
            i += 16
            continue
        if c >= 32:
            out.append(b[i:i + 2])
        elif c in (10, 13, 24, 30, 31):
            out.append("-" if c == 24 else " ")
        i += 2
    return b"".join(x if isinstance(x, bytes) else x.encode("utf-16-le") for x in out).decode("utf-16-le", "replace").strip()


def hwp(p):
    try:
        import olefile
    except ImportError:
        sys.exit("olefile이 필요합니다: pip install olefile")
    if not olefile.isOleFile(str(p)):
        sys.exit("HWP 5.0 형식이 아닙니다. 한글에서 PDF나 HWPX로 다시 저장해 달라고 하세요")
    with olefile.OleFileIO(str(p)) as o:
        flag = struct.unpack_from("<I", o.openstream("FileHeader").read(), 36)[0]
        if flag & 2:
            sys.exit("암호가 걸린 문서입니다. 암호를 푼 파일을 달라고 하세요")
        if flag & 4:
            if o.exists("PrvText"):
                print("주의: 배포용 문서라 앞부분 미리보기만 읽었습니다. 전체를 보려면 PDF가 필요합니다", file=sys.stderr)
                return o.openstream("PrvText").read().decode("utf-16-le", "replace")
            sys.exit("배포용 문서라 읽을 수 없습니다. PDF를 달라고 하세요")
        secs = sorted((s for s in o.listdir() if s[0] == "BodyText"), key=lambda s: int(re.sub(r"\D", "", s[1]) or 0))
        out = []
        for s in secs:
            b = o.openstream(s).read()
            if flag & 1:
                b = zlib.decompressobj(-15).decompress(b, LIMIT)
            i = 0
            while i + 4 <= len(b):
                h = struct.unpack_from("<I", b, i)[0]
                i += 4
                n = h >> 20
                if n == 0xFFF:
                    n = struct.unpack_from("<I", b, i)[0]
                    i += 4
                if h & 0x3FF == 67:
                    t = para(b[i:i + n])
                    if t:
                        out.append(t)
                i += n
        return "\n".join(out)


def pdf(p):
    if shutil.which("pdftotext"):
        r = subprocess.run(["pdftotext", "-layout", "--", str(p), "-"], capture_output=True)
        if r.returncode:
            sys.exit("PDF를 읽지 못했습니다: " + r.stderr.decode("utf-8", "replace"))
        pages = r.stdout.decode("utf-8", "replace").rstrip("\f").split("\f")
    else:
        try:
            import pypdf
        except ImportError:
            sys.exit("pdftotext(poppler-utils)나 pypdf가 필요합니다: pip install pypdf")
        pages = [x.extract_text() or "" for x in pypdf.PdfReader(str(p)).pages]
    return "\n".join(f"[{i}쪽]\n{t.strip()}" for i, t in enumerate(pages, 1))


def main():
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    p = pathlib.Path(sys.argv[1])
    kind = {".hwp": hwp, ".hwpx": hwpx, ".pdf": pdf, ".docx": docx}.get(p.suffix.lower())
    if not kind and p.suffix.lower() not in (".txt", ".md"):
        sys.exit("지원 형식: hwp, hwpx, pdf, docx, txt, md")
    text = kind(p) if kind else p.read_text(encoding="utf-8-sig", errors="replace")
    body = re.sub(r"\[\d+쪽\]|\s", "", text)
    if len(body) < 100:
        print("주의: 글자가 거의 없습니다. 스캔 문서일 수 있으니 쪽을 그림으로 직접 읽으세요", file=sys.stderr)
    if len(sys.argv) == 3:
        pathlib.Path(sys.argv[2]).write_text(text, encoding="utf-8")
        print(f"{len(body):,}자 저장: {sys.argv[2]}")
    else:
        print(text)


if __name__ == "__main__":
    main()
