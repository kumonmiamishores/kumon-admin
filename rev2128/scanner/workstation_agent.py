"""Controlled station candidate. Native signed service/key store and actual engine verification required."""
import hashlib,json,time
from scan import policy_pdf,MAX
SOURCE={'policies_procedures':'center_scanner','direct_debit':'center_scanner','enrollment':'kumon_download'}
def attest(data,challenge,scan_exact_bytes,sign,now=lambda:int(time.time()*1000)):
    # Engine adapter must scan an exclusive immutable private copy of these exact bytes,
    # report a verified clean verdict and signature update time; never trust UI input.
    if not isinstance(data,bytes) or not 10<=len(data)<=MAX or not policy_pdf(data):raise ValueError('PDF rejected')
    kind=challenge['kind']
    if SOURCE.get(kind)!=challenge.get('source'):raise ValueError('Invalid source')
    digest=hashlib.sha256(data).hexdigest()
    evidence=scan_exact_bytes(data)
    t=now()
    if not evidence or evidence.get('clean') is not True or evidence.get('sha256')!=digest or not isinstance(evidence.get('signature_date'),int) or not t-86400000<=evidence['signature_date']<=t or not isinstance(evidence.get('engine'),str) or not evidence['engine']:raise ValueError('Security validation unavailable')
    values=['ekms-scan-v1',challenge['device_id'],challenge['actor_id'],challenge['request_id'],challenge['nonce'],kind,SOURCE[kind],digest,len(data),t,evidence['engine'],evidence['signature_date'],True,True]
    attestation=dict(zip(['device_id','actor_id','request_id','nonce','kind','source','sha256','size','scanned_at','engine','signature_date','pdf_valid','malware_clean'],values[1:]))
    signature=sign(json.dumps(values,separators=(',',':'),ensure_ascii=False).encode('utf-8'))
    if not isinstance(signature,bytes) or len(signature)!=64:raise ValueError('Device signing unavailable')
    return attestation,signature
