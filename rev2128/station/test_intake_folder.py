import unittest,tempfile
from pathlib import Path
from intake_folder import resolve_input,read_stable_pdf
from pypdf import PdfWriter
class Intake(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.root=Path(self.tmp.name)
  for device in ['Brother','Plustek','Kumon']:
   folder=self.root/device;folder.mkdir();w=PdfWriter();w.add_blank_page(width=612,height=792);w.write(folder/'test.pdf')
 def test_device_routes(self):
  for device in ['brother','plustek']:
   for kind in ['policies_procedures','direct_debit']:
    p=resolve_input(self.root,device,'test.pdf',kind);self.assertTrue(read_stable_pdf(p,0).startswith(b'%PDF'))
  self.assertTrue(resolve_input(self.root,'kumon','test.pdf','enrollment').is_file())
 def test_wrong_source_and_traversal(self):
  for d,f,k in [('brother','test.pdf','enrollment'),('kumon','test.pdf','direct_debit'),('brother','../test.pdf','direct_debit'),('brother','C:test.pdf','direct_debit'),('brother','folder\\test.pdf','direct_debit')]:
   with self.assertRaises(ValueError):resolve_input(self.root,d,f,k)
 def test_reject_changing_file(self):
  p=self.root/'Brother'/'test.pdf'
  with self.assertRaises(ValueError):read_stable_pdf(p,0,lambda _:p.write_bytes(b'changed'))
 def test_reject_link(self):
  p=self.root/'Brother'/'linked.pdf';p.symlink_to(self.root/'Kumon'/'test.pdf')
  with self.assertRaises(ValueError):resolve_input(self.root,'brother','linked.pdf','direct_debit')
 def test_reject_non_pdf(self):
  p=self.root/'Brother'/'bad.pdf';p.write_bytes(b'not a valid pdf')
  with self.assertRaises(ValueError):read_stable_pdf(p,0)
