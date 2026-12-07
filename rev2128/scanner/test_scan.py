import hashlib, io, unittest
from pypdf import PdfWriter
from scan import policy_pdf, verdict
def sample(active=False,encrypted=False):
    w=PdfWriter();w.add_blank_page(width=200,height=200)
    if active:w.add_js('app.alert("test")')
    if encrypted:w.encrypt('fixture')
    b=io.BytesIO();w.write(b);return b.getvalue()
class Tests(unittest.TestCase):
    def test_valid(self):self.assertTrue(policy_pdf(sample()))
    def test_malformed(self):self.assertFalse(policy_pdf(b'%PDF-1.4\n%%EOF'))
    def test_active(self):self.assertFalse(policy_pdf(sample(active=True)))
    def test_encrypted(self):self.assertFalse(policy_pdf(sample(encrypted=True)))
    def test_hash(self):self.assertEqual(verdict(sample(),'wrong',lambda x:'ClamAV mock')['decision'],'reject')
    def test_scanner_failure(self):
        b=sample();self.assertEqual(verdict(b,hashlib.sha256(b).hexdigest(),lambda x:None)['decision'],'reject')
    def test_clean_contract(self):
        b=sample();self.assertEqual(verdict(b,hashlib.sha256(b).hexdigest(),lambda x:'ClamAV mock')['decision'],'clean')
if __name__=='__main__':unittest.main()
