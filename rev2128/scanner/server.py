"""Candidate loopback-only gateway. Requires independently accepted TLS ingress and ClamAV."""
import hmac,json,os,re
from http.server import BaseHTTPRequestHandler,HTTPServer
from scan import MAX,verdict
TOKEN=os.environ.get('EKMS_SCANNER_TOKEN','')
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def reply(self,status,body):
        b=json.dumps(body,separators=(',',':')).encode()
        self.send_response(status);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
    def do_POST(self):
        if self.path!='/scan':return self.reply(404,{'decision':'reject'})
        if not TOKEN or not hmac.compare_digest(self.headers.get('Authorization',''),'Bearer '+TOKEN):return self.reply(401,{'decision':'reject'})
        length=self.headers.get('Content-Length','');digest=self.headers.get('X-Content-SHA256','')
        if self.headers.get('Transfer-Encoding') or self.headers.get('Content-Type')!='application/pdf' or not re.fullmatch(r'[0-9]{1,8}',length) or not 10<=int(length)<=MAX or not re.fullmatch(r'[a-f0-9]{64}',digest):return self.reply(400,{'decision':'reject'})
        self.connection.settimeout(10)
        try:
            data=self.rfile.read(int(length))
            if len(data)!=int(length):return self.reply(400,{'decision':'reject'})
            result=verdict(data,digest)
            return self.reply(200,result)
        except Exception:return self.reply(400,{'decision':'reject'})
if __name__=='__main__':
    if len(TOKEN)<32:raise SystemExit('Scanner secret required')
    HTTPServer(('127.0.0.1',8099),Handler).serve_forever()
