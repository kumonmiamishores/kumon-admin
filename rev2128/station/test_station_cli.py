import unittest,tempfile,hashlib,base64
from pathlib import Path
from station_cli import initialize,sign_envelope
from cryptography.hazmat.primitives.asymmetric import ec,utils
from cryptography.hazmat.primitives import hashes
import json,time
class Station(unittest.TestCase):
 def test_encrypted_key_and_real_signature(self):
  with tempfile.TemporaryDirectory() as d:
   root=Path(d);key=root/'key.pem';pub=root/'public.json';pdf=root/'synthetic.pdf';pdf.write_bytes(base64.b64decode('JVBERi0xLjMKJZOMi54gUmVwb3J0TGFiIEdlbmVyYXRlZCBQREYgZG9jdW1lbnQgKG9wZW5zb3VyY2UpCjEgMCBvYmoKPDwKL0YxIDIgMCBSCj4+CmVuZG9iagoyIDAgb2JqCjw8Ci9CYXNlRm9udCAvSGVsdmV0aWNhIC9FbmNvZGluZyAvV2luQW5zaUVuY29kaW5nIC9OYW1lIC9GMSAvU3VidHlwZSAvVHlwZTEgL1R5cGUgL0ZvbnQKPj4KZW5kb2JqCjMgMCBvYmoKPDwKL0NvbnRlbnRzIDcgMCBSIC9NZWRpYUJveCBbIDAgMCA1OTUuMjc1NiA4NDEuODg5OCBdIC9QYXJlbnQgNiAwIFIgL1Jlc291cmNlcyA8PAovRm9udCAxIDAgUiAvUHJvY1NldCBbIC9QREYgL1RleHQgL0ltYWdlQiAvSW1hZ2VDIC9JbWFnZUkgXQo+PiAvUm90YXRlIDAgL1RyYW5zIDw8Cgo+PiAKICAvVHlwZSAvUGFnZQo+PgplbmRvYmoKNCAwIG9iago8PAovUGFnZU1vZGUgL1VzZU5vbmUgL1BhZ2VzIDYgMCBSIC9UeXBlIC9DYXRhbG9nCj4+CmVuZG9iago1IDAgb2JqCjw8Ci9BdXRob3IgKGFub255bW91cykgL0NyZWF0aW9uRGF0ZSAoRDoyMDI2MTIwNzAwMjA1MS0wNScwMCcpIC9DcmVhdG9yIChhbm9ueW1vdXMpIC9LZXl3b3JkcyAoKSAvTW9kRGF0ZSAoRDoyMDI2MTIwNzAwMjA1MS0wNScwMCcpIC9Qcm9kdWNlciAoUmVwb3J0TGFiIFBERiBMaWJyYXJ5IC0gXChvcGVuc291cmNlXCkpIAogIC9TdWJqZWN0ICh1bnNwZWNpZmllZCkgL1RpdGxlICh1bnRpdGxlZCkgL1RyYXBwZWQgL0ZhbHNlCj4+CmVuZG9iago2IDAgb2JqCjw8Ci9Db3VudCAxIC9LaWRzIFsgMyAwIFIgXSAvVHlwZSAvUGFnZXMKPj4KZW5kb2JqCjcgMCBvYmoKPDwKL0ZpbHRlciBbIC9BU0NJSTg1RGVjb2RlIC9GbGF0ZURlY29kZSBdIC9MZW5ndGggMTg0Cj4+CnN0cmVhbQpHYXI/KDRVXStsKGtfU15NTiRobl1xXFxPQ1w8UyhxT1s/LVUjOGhFTUlLJFBxIztEaDczaiREODAzSzM5NzpqPCFAXWJGJ1UvZTQ6c2g2KCRRJylePThhdSxoQkNOW2kraDVuME9LQE0mUVhjLTQwPCJLS2slTUlpbF9zSywmPzgmZmxFOTFba1wqNGk5NmRwU2I6ZDhdM1NUJjo8Li9BSSwzUVFRYlBEU3Fmc0UyIi00SFRIaX4+ZW5kc3RyZWFtCmVuZG9iagp4cmVmCjAgOAowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwNjEgMDAwMDAgbiAKMDAwMDAwMDA5MiAwMDAwMCBuIAowMDAwMDAwMTk5IDAwMDAwIG4gCjAwMDAwMDA0MDIgMDAwMDAgbiAKMDAwMDAwMDQ3MCAwMDAwMCBuIAowMDAwMDAwNzMxIDAwMDAwIG4gCjAwMDAwMDA3OTAgMDAwMDAgbiAKdHJhaWxlcgo8PAovSUQgCls8ZTBlNzkxZjhkNmZlNThjMGM4ZTNmNzMwMmM4OTdiZmQ+PGUwZTc5MWY4ZDZmZTU4YzBjOGUzZjczMDJjODk3YmZkPl0KJSBSZXBvcnRMYWIgZ2VuZXJhdGVkIFBERiBkb2N1bWVudCAtLSBkaWdlc3QgKG9wZW5zb3VyY2UpCgovSW5mbyA1IDAgUgovUm9vdCA0IDAgUgovU2l6ZSA4Cj4+CnN0YXJ0eHJlZgoxMDY0CiUlRU9GCg=='))
   initialize(key,pub,b'test password only');self.assertIn(b'ENCRYPTED PRIVATE KEY',key.read_bytes())
   challenge=dict(device_id='device',actor_id='actor',request_id='request',nonce='nonce',kind='enrollment',source='kumon_download')
   now=int(time.time()*1000);scan=lambda b:dict(clean=True,sha256=hashlib.sha256(b).hexdigest(),signature_date=now,engine='mock')
   result=sign_envelope(pdf,challenge,key,b'test password only',scan);a=result['scan_attestation'];sig=base64.urlsafe_b64decode(result['scan_signature']+'==')
   v=json.loads(pub.read_bytes());n=lambda key:int.from_bytes(base64.urlsafe_b64decode(v[key]+'='),'big')
   pk=ec.EllipticCurvePublicNumbers(n('x'),n('y'),ec.SECP256R1()).public_key()
   values=['ekms-scan-v1']+[a[k] for k in ['device_id','actor_id','request_id','nonce','kind','source','sha256','size','scanned_at','engine','signature_date','pdf_valid','malware_clean']]
   pk.verify(utils.encode_dss_signature(int.from_bytes(sig[:32],'big'),int.from_bytes(sig[32:],'big')),json.dumps(values,separators=(',',':')).encode(),ec.ECDSA(hashes.SHA256()))
   with self.assertRaises(ValueError):sign_envelope(pdf,challenge,key,b'test password only',lambda b:None)
if __name__=='__main__':unittest.main()
