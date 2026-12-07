import hashlib,unittest
from test_scan import sample
from workstation_agent import attest
class Station(unittest.TestCase):
 def setUp(self):
  self.b=sample();self.c=dict(device_id='d',actor_id='a',request_id='r',nonce='n',kind='enrollment',source='kumon_download')
  self.scan=lambda b:dict(clean=True,sha256=hashlib.sha256(b).hexdigest(),signature_date=1000,engine='fixture')
 def test_exact_bytes(self):
  a,s=attest(self.b,self.c,self.scan,lambda b:b'x'*64,lambda:2000);self.assertEqual(a['sha256'],hashlib.sha256(self.b).hexdigest());self.assertEqual(len(s),64)
 def test_unknown_source(self):
  with self.assertRaises(ValueError):attest(self.b,{**self.c,'source':'email'},self.scan,lambda b:b'x'*64,lambda:2000)
 def test_no_scan(self):
  with self.assertRaises(ValueError):attest(self.b,self.c,lambda b:None,lambda b:b'x'*64,lambda:2000)
 def test_no_key(self):
  with self.assertRaises(ValueError):attest(self.b,self.c,self.scan,lambda b:b'',lambda:2000)
 def test_changed_bytes(self):
  with self.assertRaises(ValueError):attest(self.b,self.c,lambda b:{**self.scan(b),'sha256':'bad'},lambda b:b'x'*64,lambda:2000)
if __name__=='__main__':unittest.main()
