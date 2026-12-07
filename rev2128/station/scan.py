"""Private scanner candidate. Run under restricted service account; no document logging."""
import hashlib, hmac, io, socket, struct
from pypdf import PdfReader
from pypdf.generic import IndirectObject, DictionaryObject, ArrayObject, NameObject

MAX=20_000_000
# Strict archival intake: no JavaScript, actions, attachments, XFA or multimedia.
FORBIDDEN={'/JavaScript','/JS','/OpenAction','/AA','/Launch','/EmbeddedFiles','/EmbeddedFile','/Filespec','/RichMedia','/XFA','/SubmitForm','/ImportData','/GoToR','/URI','/Movie','/Sound','/Rendition','/3D'}
def policy_pdf(data):
    if not isinstance(data,bytes) or not 10<=len(data)<=MAX or not data.startswith(b'%PDF-') or not data.rstrip().endswith(b'%%EOF'): return False
    try:
        r=PdfReader(io.BytesIO(data),strict=True)
        if r.is_encrypted or not 1<=len(r.pages)<=500:return False
        todo=[r.trailer]; seen=set(); count=0
        while todo:
            x=todo.pop();count+=1
            if count>200000:return False
            if isinstance(x,IndirectObject):
                key=(x.idnum,x.generation)
                if key in seen:continue
                seen.add(key);todo.append(x.get_object())
            elif isinstance(x,DictionaryObject):
                if any(str(k) in FORBIDDEN for k in x.keys()):return False
                todo.extend(x.values())
            elif isinstance(x,ArrayObject):todo.extend(x)
            elif isinstance(x,NameObject) and str(x) in FORBIDDEN:return False
        return True
    except Exception:return False

def _reply(s):
    b=bytearray()
    while len(b)<4096:
        part=s.recv(1024)
        if not part:break
        b.extend(part)
        if b'\0' in b:return bytes(b).split(b'\0',1)[0].decode('ascii','strict')
    raise ValueError('Incomplete scanner response')

def clamd_scan(data,path='/run/clamav/clamd.ctl'):
    with socket.socket(socket.AF_UNIX,socket.SOCK_STREAM) as s:
        s.settimeout(8);s.connect(path);s.sendall(b'zINSTREAM\0')
        for pos in range(0,len(data),65536):
            b=data[pos:pos+65536];s.sendall(struct.pack('!I',len(b))+b)
        s.sendall(b'\0\0\0\0')
        if _reply(s)!='stream: OK':return None
    with socket.socket(socket.AF_UNIX,socket.SOCK_STREAM) as s:
        s.settimeout(3);s.connect(path);s.sendall(b'zVERSION\0');v=_reply(s)
        return v if v.startswith('ClamAV ') else None

def verdict(data,expected_digest,scan=clamd_scan):
    digest=hashlib.sha256(data).hexdigest()
    if not hmac.compare_digest(digest,expected_digest) or not policy_pdf(data):return {'decision':'reject'}
    try:version=scan(data)
    except Exception:return {'decision':'reject'}
    if not version:return {'decision':'reject'}
    return {'decision':'clean','sha256':digest,'pdf_valid':True,'malware_scan_complete':True,'policy_scan_complete':True,'engine_version':version}
