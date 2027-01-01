"""Make an anonymous locator for selected cells in the public NSUT PDFs.

Each page stores its byte range, checksum and positions of text operators.
Never serialize the glyphs or extracted text. Only verified regular reports
with this specific PDF producer and an unambiguous name line are supported.
"""
import hashlib
import re
import zlib
from pathlib import Path

TOKEN = re.compile(rb'<([0-9A-Fa-f]+)>\s*Tj')
ROLL = re.compile(r'20\d\dU[A-Z]{2}\d{3,6}')
NAME = re.compile(r"[A-Za-z][A-Za-z .'-]{0,79}")


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def glyphs(token):
    if len(token) % 4:
        return ''
    return ''.join(chr(int(token[i:i+4], 16)+29) for i in range(0,len(token),4))


def locate(doc, year, term, file_id, expected):
    data = Path(doc.name).read_bytes()
    pages = []
    entries = 0
    cursor = 0
    for page in doc:
        streams = page.get_contents()
        parts, chunks = [], []
        for stream in streams:
            chunk = doc.xref_stream_raw(stream)
            start = data.find(chunk[:64],cursor)
            if start<0:
                start = data.find(chunk[:64],0,cursor+64)
            if data[start:start+len(chunk)]!=chunk:
                start = data.find(chunk)
            require(start>=0 and data[start:start+len(chunk)]==chunk, 'unknown stream location')
            cursor = start+len(chunk)
            parts.append((start,len(chunk)))
            chunks.append(zlib.decompress(chunk))
        offset = min(start for start,_ in parts)
        stop = max(start+size for start,size in parts)
        require(stop-offset<1000000, 'page streams too widely spaced')
        raw = data[offset:stop]
        source = b'\n'.join(chunks)
        tokens = TOKEN.findall(source)
        # Only decode roll-like tokens for indexing. Verify each selected
        # glyph against the text layer and the positions of the printed cells.
        rolls = {}
        for i, token in enumerate(tokens):
            if 40<=len(token)<=52 and token.startswith(b'00150013'):
                roll = glyphs(token)
                if ROLL.fullmatch(roll):
                    rolls.setdefault(roll, []).append(i)
        positions = sorted(i for group in rolls.values() for i in group)
        words = page.get_text('words',flags=0)
        hdr = [w for w in words if w[4]=='SGPA' and w[0]>900]
        require(len(hdr)==1, 'missing score column')
        mid = (hdr[0][0]+hdr[0][2])/2
        grades = [w for w in words if abs((w[0]+w[2])/2-mid)<12 and w[1]>hdr[0][1]]
        names = [(span['origin'][0],span['bbox'][1],span['text'])
                 for block in page.get_text('dict',flags=0)['blocks'] for line in block['lines']
                 for span in line['spans'] if 90<span['origin'][0]<125]
        cells = []
        for w in words:
            roll = w[4]
            if w[0]>130 or not ROLL.fullmatch(roll) or not roll.startswith(str(year-4)):
                continue
            require(rolls.get(roll), 'missing roll')
            idx = rolls[roll].pop(0)
            entries += 1
            name = ' '.join(' '.join(v[2].split()) for v in names if 2.0<w[1]-v[1]<6.0)
            require(NAME.fullmatch(name) and ' '.join(glyphs(tokens[idx+1]).split())==name, 'ambiguous student name')
            score = [v[4] for v in grades if abs(v[1]-w[1])<10]
            require(len(score)==1, 'ambiguous score')
            if score[0] in ("RL","NA","AB","--"):
                cells.extend((idx,0))
                continue
            end = min((v for v in positions if v>idx),default=len(tokens))
            found = [j for j in range(idx+2,end) if len(tokens[j])==4*len(score[0]) and glyphs(tokens[j])==score[0]]
            require(len(found)==1, 'score token alignment')
            cells.extend((idx,found[0]))
        if cells:
            entry = [offset,len(raw),hashlib.sha256(raw).hexdigest(),cells]
            if len(parts)>1:
                entry.append([[start-offset,size] for start,size in parts])
            pages.append(entry)
    require(entries==expected and expected>1500, 'incomplete class')
    return dict(year=year,term=term,file=file_id,total=expected,size=len(data),pages=sorted(pages))
