"""Local controlled-station candidate. No file uploads or network APIs.
Owner provisions an encrypted P-256 key and registers its public key separately.
"""
import argparse,base64,getpass,hashlib,json,os,re,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import ec,utils
from cryptography.hazmat.primitives.serialization import load_pem_private_key
from workstation_agent import attest
from scan import MAX
from intake_folder import resolve_input,read_stable_pdf
def b64(data):return base64.urlsafe_b64encode(data).decode('ascii').rstrip('=')
def write_new(path,data):
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'wb') as f:f.write(data)
def initialize(key_path,public_path,password):
    key=ec.generate_private_key(ec.SECP256R1())
    n=key.public_key().public_numbers()
    write_new(key_path,key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.BestAvailableEncryption(password)))
    write_new(public_path,json.dumps({'kty':'EC','crv':'P-256','x':b64(n.x.to_bytes(32,'big')),'y':b64(n.y.to_bytes(32,'big'))}).encode())
def engine_scan(data,executable):
    # clamscan scans stdin: no temporary plaintext PDF. Verify signature database version before and after.
    def version():
        v=subprocess.run([executable,'--version'],capture_output=True,check=True,timeout=15).stdout.decode('ascii').strip()
        m=re.fullmatch(r'ClamAV [^/]+/[0-9]+/(.+)',v)
        if not m:raise ValueError('Unknown database freshness')
        t=datetime.strptime(m.group(1),'%a %b %d %H:%M:%S %Y').replace(tzinfo=timezone.utc)
        return v,int(t.timestamp()*1000)
    before,stamp=version()
    result=subprocess.run([executable,'--no-summary','--max-filesize=20M','--max-scansize=100M','--alert-exceeds-max=yes','-'],input=data,capture_output=True,timeout=90)
    after,_=version()
    if result.returncode!=0 or before!=after or result.stdout.strip()!=b'stdin: OK':raise ValueError('Scanner rejected or unavailable')
    return {'clean':True,'sha256':hashlib.sha256(data).hexdigest(),'signature_date':stamp,'engine':before}
def sign_envelope(pdf,challenge,key_path,password,scanner):
    data=read_stable_pdf(pdf)
    key=load_pem_private_key(Path(key_path).read_bytes(),password)
    if not isinstance(key,ec.EllipticCurvePrivateKey) or not isinstance(key.curve,ec.SECP256R1):raise ValueError('Invalid station key')
    def sign(message):
        r,s=utils.decode_dss_signature(key.sign(message,ec.ECDSA(hashes.SHA256())))
        return r.to_bytes(32,'big')+s.to_bytes(32,'big')
    a,s=attest(data,challenge,scanner,sign)
    return {'scan_attestation':a,'scan_signature':b64(s)}
def main():
    p=argparse.ArgumentParser();sub=p.add_subparsers(dest='action',required=True)
    k=sub.add_parser('initialize');k.add_argument('--key',required=True);k.add_argument('--public',required=True)
    a=sub.add_parser('attest');a.add_argument('--key',required=True);a.add_argument('--pdf',required=True);a.add_argument('--intake-root',required=True);a.add_argument('--device',choices=['brother','plustek','kumon'],required=True);a.add_argument('--challenge',required=True);a.add_argument('--output',required=True);a.add_argument('--clamscan',required=True)
    args=p.parse_args()
    try:
        password=getpass.getpass('Station key password: ').encode()
        if not password:raise ValueError('Password required')
        if args.action=='initialize':
            if password!=getpass.getpass('Confirm password: ').encode():raise ValueError('Mismatch')
            initialize(args.key,args.public,password)
        else:
            with open(args.challenge,'rb') as f:challenge=json.loads(f.read(12001))
            pdf=resolve_input(args.intake_root,args.device,args.pdf,challenge['kind'])
            result=sign_envelope(pdf,challenge,args.key,password,lambda data:engine_scan(data,args.clamscan))
            write_new(args.output,json.dumps(result,separators=(',',':')).encode())
        print('Completed')
    except Exception:print('Station operation rejected; no document transferred.',file=sys.stderr);return 1
    return 0
if __name__=='__main__':sys.exit(main())
