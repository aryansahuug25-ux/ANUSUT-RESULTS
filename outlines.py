"""Read the university's 2024-25 outlined glyphs without OCR guesses."""
import re
from collections import Counter, defaultdict
# PDF path operations identify the Courier glyph independently of position.
GLYPHS = {
  "mlcccclccccllcccclcccclcccclccccllhf": "y",
  "mllcccclcccclllccccclhf": "1",
  "mccccccccccccccccccchmccccccchf": "9",
  "mlccclllcccccccccccccccccchf": "2",
  "mlccccclccccchmcccclcccclhf": "0",
  "mlcccccclcccclccccllcccccllcccclcccchf": "U",
  "mllcccclcccccccccclcccclhmlccccllhmlccccllhf": "B",
  "mllcccclccccllllcccclllccccllhf": "T",
  "mcccccccccccccccccccccccccccccccccccccchf": "3",
  "mcccccccchmcccccccchf": "O",
  "mlcccclcccclcccccllcccclcccclhf": "J",
  "mlllcccclccccllccccllcccclccccllhmlllhf": "A",
  "mcccclcccccccccccccccccccccclccccccccccccccccccchf": "S",
  "mlllcccclcccclllllllcccclcccclllhf": "W",
  "mllcccclcccclllcccclcccclhf": "I",
  "mlllccccllcccclllcccclcccclhf": "L",
  "mllcccclccccllccccllllcccclcccclllhf": "N",
  "mlcccccclccccccclcccccccccclcccllcccclcccchf": "G",
  "mlllcccclcccclcccclcccclllllcccclcccclcccclccccllhf": "H",
  "mlcccclcccclccccllllllhmlllhf": "4",
  "mcccccccccccccccccchmcccccccchmcccccccchf": "8",
  "mlccccllllccccclhf": "7",
  "mcccccccchf": ".",
  "mccccccccccccccccccccchmcccccccchf": "6",
  "mllcccclcccclllcccclcccccccccclclhmlcccccllhf": "R",
  "mllcccclcccclllcccclcccccclhmlccccllhf": "P",
  "mlccccccccccccccccccccllcccclhf": "5",
  "mllcccclcccclccccllllcccclcccclcccclllllhf": "M",
  "mcccclcccccccccclcccccccccccccclccccchf": "C",
  "mllcccclcccclllcccclcccclllcccclcccclcclcccclccclhf": "K",
  "mlllccccllcccclllccccllccccllllcccclcccclhf": "E",
  "mllcccclcccclllcccclccccllhf": "V",
  "mlcccclccccclcccclcccchmlccclcccllhf": "D",
  "mllcccclcccclllcccclcccllcccclcccclhf": "Y",
  "mlcccccllccccllcccccllcccccllccccclhf": "*",
  "mccccccccccccccccclcccccccccccccccccccclcccchf": "s",
  "mlccccccccccccccccclhmcccclhf": "e",
  "mlcccclcccclcccclcccclcccclcccclcccclhf": "n",
  "mlcccccccccccllccccllccccllcccclhf": "t",
  "mllllhmllcccclcccclllcccclhf": "i",
  "mlccccccclcccccccccccccllcccclhmccccccclhf": "a",
  "mllcccclcccclllcccclhf": "l",
  "mllccccllccclcccclcclcccccccchmcccccccchf": "g",
  "mlccccccccccllcccclcccclllcccclhf": "r",
  "mllcccclhf": ",",
  "mlccccllcccccllccccllccccllcccclhf": "u",
  "mllcccclcccclllccccllccccllllcccclcccclhf": "F",
  "mllccccllllllccccllllhf": "Z",
  "mlccccccccccccccclcccccccchmcccccccchf": "Q",
  "mlcccclccccllcccclccccllcccclccccllcccclcccclhf": "X"
}
MOVE = re.compile(rb'1\.000000 0\.000000 0\.000000 1\.000000 ([\d.]+) ([\d.]+) cm\s+[\d. ]+rg\n')
DELTA = re.compile(rb'(q )?1 0 0 1 ([-\d.]+) ([-\d.]+) cm\n')
STRIP = b'- .0123456789\n*\r'

def paths(page):
    data=page.read_contents()
    if b'1.000000 0.000000 0.000000 1.000000 ' in data:
        parts=MOVE.split(data)
        for i in range(1,len(parts),3):
            x=float(parts[i])
            if x<320 or x>1300:
                yield x,float(parts[i+1]),parts[i+2].split(b'Q',1)[0].strip()
    else:
        parts=DELTA.split(data)
        x=y=0
        for i in range(1,len(parts),4):
            if parts[i] or b"0.75 0 0 -0.75" in parts[i-1]:
                x=y=0
            x+=float(parts[i+1])
            y+=float(parts[i+2])
            if x<320 or x>1300:
                path=parts[i+3].split(b'\nQ',1)[0].split(b' rg\n')[-1].strip()
                if b' c' in path:
                    yield x,y,path

def glyphs(page):
    for x,y,path in paths(page):
        pattern=path.translate(None,STRIP).decode('ascii')
        char=GLYPHS.get(pattern,'?')
        yield x,y,char

def center_dx(path):
    # Each letter uses a different pen origin. Use the ink box midpoint to
    # recover spaces in the fixed-width name field.
    coords=path.translate(None,b'mclhf*').split()
    xs=[float(v) for v in coords[::2]]
    return (max(xs)+min(xs))/2

def rows(page,year):
    data=[]
    for x,y,path in paths(page):
        symbol=GLYPHS.get(path.translate(None,STRIP).decode('ascii'),'?')
        if 120<x<320 and symbol!='?':
            x+=center_dx(path)
        data.append((x,y,symbol))
    line=''.join(c for _,_,c in data)
    start=line.find('SGPACS')
    if start<11:
        raise ValueError('No header')
    centers=[(data[start+a][0]+data[start+b][0])/2 for a,b in [(-11,-7),(-6,-1),(0,3)]]
    candidates=[(x,y,c) for x,y,c in data if x>1300]
    for match in re.finditer(r'20\d\dU[A-Z]{2}\d{4}',line):
        roll=match[0]
        if not roll.startswith(str(year-4)):
            continue
        x,y,_=data[match.start()]
        if not 55<x<105:
            raise ValueError('roll outside expected column')
        name=''
        last=0
        for pos in range(match.end(),min(match.end()+80,len(data))):
            a,b,c=data[pos]
            if not -14<b-y<-2.7 or a>315 or a<x+55:
                break
            if last and a-last>8.4:
                name+=' '
            name+=c
            last=a
        grades=[''.join(c for a,b,c in candidates if -9<b-y<3 and abs(a-mid)<14) for mid in centers]
        yield (roll,name,*grades)
