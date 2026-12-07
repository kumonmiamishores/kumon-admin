"""Local intake paths for Brother/Plustek/Kumon. No upload, movement or deletion.
Only operator-selected files from a restricted configured root are accepted.
"""
from pathlib import Path
import os,stat,time
from scan import MAX,policy_pdf
SOURCE_FOR={'brother':'center_scanner','plustek':'center_scanner','kumon':'kumon_download'}
FOLDER_FOR={'brother':'Brother','plustek':'Plustek','kumon':'Kumon'}
REPARSE=getattr(stat,'FILE_ATTRIBUTE_REPARSE_POINT',0x400)
def _safe_stat(path):
    s=path.lstat()
    if stat.S_ISLNK(s.st_mode) or getattr(s,'st_file_attributes',0)&REPARSE:raise ValueError('Linked path not allowed')
    return s
def _checked_path(path):
    path=Path(os.path.abspath(path))
    for entry in (*reversed(path.parents),path):_safe_stat(entry)
    return path
def resolve_input(root,device,filename,kind):
    if device not in SOURCE_FOR or SOURCE_FOR[device]!=('kumon_download' if kind=='enrollment' else 'center_scanner') or kind not in ('enrollment','policies_procedures','direct_debit'):raise ValueError('Source does not match document type')
    if not isinstance(filename,str) or not filename or Path(filename).name!=filename or any(x in filename for x in ('/', '\\', ':')) or not filename.lower().endswith('.pdf'):raise ValueError('Select one PDF filename')
    root=_checked_path(root);folder=_checked_path(root/FOLDER_FOR[device]);p=_checked_path(folder/filename)
    if not root.is_dir() or not folder.is_dir() or not stat.S_ISREG(_safe_stat(p).st_mode):raise ValueError('Invalid intake file')
    return p
def read_stable_pdf(path,settle_seconds=1.0,sleep=time.sleep):
    # Do not accept files which are still being written; attestation binds exact read bytes.
    if settle_seconds<0:raise ValueError('Invalid settle interval')
    path=_checked_path(path);a=_safe_stat(path)
    if not stat.S_ISREG(a.st_mode) or not 10<=a.st_size<=MAX:raise ValueError('Invalid PDF size')
    sleep(settle_seconds);b=_safe_stat(path)
    signature=lambda s:(s.st_dev,s.st_ino,s.st_size,s.st_mtime_ns,s.st_ctime_ns)
    if signature(a)!=signature(b):raise ValueError('Scan still changing')
    flags=os.O_RDONLY|getattr(os,'O_BINARY',0)|getattr(os,'O_NOFOLLOW',0)
    with os.fdopen(os.open(path,flags),'rb') as f:
        if signature(os.fstat(f.fileno()))!=signature(b):raise ValueError('File changed')
        data=f.read(MAX+1)
        if signature(os.fstat(f.fileno()))!=signature(b):raise ValueError('File changed')
    if signature(_safe_stat(path))!=signature(b) or len(data)!=b.st_size or not policy_pdf(data):raise ValueError('PDF rejected')
    return data
