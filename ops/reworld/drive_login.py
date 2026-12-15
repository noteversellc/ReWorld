"""One-time local desktop OAuth flow. No request logging."""
import base64, hashlib, json, os, secrets, time
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import urlencode, urlsplit, parse_qs
from urllib.request import urlopen
from check_drive_client import validate

SCOPE = 'https://www.googleapis.com/auth/drive.file'

def main():
    os.umask(0o077)
    folder = Path.home()/'.config'/'reworld'
    client = json.loads((folder/'drive-desktop.json').read_bytes())
    validate(client)
    app = client['installed']
    target = folder/'drive-refresh.json'
    if target.exists():
        raise SystemExit('Existing authorization retained')
    state = secrets.token_urlsafe(36)
    verifier = secrets.token_urlsafe(52)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')

    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args): pass

        def respond(self,code,text):
            self.send_response(code)
            self.send_header('Content-Type','text/plain; charset=UTF-8')
            self.send_header('Cache-Control','no-store')
            self.send_header('Referrer-Policy','no-referrer')
            self.end_headers()
            self.wfile.write(text.encode())

        def do_GET(self):
            url = urlsplit(self.path)
            if self.headers.get('Host') != host:
                return self.respond(400,'Invalid host')
            if url.path == '/connect':
                self.send_response(302)
                self.send_header('Cache-Control','no-store')
                self.send_header('Location',login)
                self.end_headers()
                return
            query = parse_qs(url.query)
            if url.path != '/' or query.get('state') != [state] or 'code' not in query:
                return self.respond(400,'授权未完成。')
            try:
                payload = urlencode(dict(client_id=app['client_id'],client_secret=app['client_secret'],
                    code=query['code'][0],code_verifier=verifier,redirect_uri=callback,
                    grant_type='authorization_code')).encode()
                with urlopen(app['token_uri'],payload,timeout=25) as r:
                    data = json.load(r)
                if data.get('scope','').split()!=[SCOPE] or not data.get('refresh_token'):
                    return self.respond(403,'未取得所需的最小权限或离线授权。')
                with target.open('x') as f:
                    json.dump(dict(refresh_token=data['refresh_token'],scope=SCOPE,client_id=app['client_id']),f)
                self.server.done=True
            except Exception:
                return self.respond(502,'授权未完成，请返回对话重试。')
            self.respond(200,'ReWorld 已收到 Google Drive 授权，请返回对话。')

    with HTTPServer(('127.0.0.1',0),Handler) as server:
        host='127.0.0.1:'+str(server.server_port)
        callback='http://'+host+'/'
        login='https://accounts.google.com/o/oauth2/v2/auth?'+urlencode(dict(
            client_id=app['client_id'],redirect_uri=callback,response_type='code',scope=SCOPE,
            state=state,access_type='offline',prompt='select_account consent',
            code_challenge=challenge,code_challenge_method='S256'))
        server.done=False
        server.timeout=3
        print(callback+'connect',flush=True)
        deadline=time.monotonic()+1800
        while not server.done and time.monotonic()<deadline:
            server.handle_request()
        print('Saved' if server.done else 'Expired')

if __name__=='__main__':main()
