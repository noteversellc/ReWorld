"""Validate a local Google desktop client download without printing credentials."""
import json
from pathlib import Path
import sys

PROJECT = 'reworld-517708'

def validate(doc):
    client = doc.get('installed', {})
    if (client.get('project_id') != PROJECT or not client.get('client_secret')
            or not client.get('client_id', '').endswith('.apps.googleusercontent.com')
            or client.get('token_uri') != 'https://oauth2.googleapis.com/token'
            or client.get('auth_uri') != 'https://accounts.google.com/o/oauth2/auth'
            or 'http://localhost' not in client.get('redirect_uris', [])):
        raise ValueError('Wrong project or unexpected desktop configuration')

def verify(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size>32768:
        raise ValueError('Invalid client file')
    validate(json.loads(path.read_bytes()))

if __name__=='__main__':
    folder=Path.home()/'Downloads'
    files=[Path(sys.argv[1])] if len(sys.argv)==2 else folder.glob('client_secret*.json')
    matched=0
    for file in files:
        try:verify(file)
        except (OSError,ValueError,AttributeError,TypeError):continue
        matched+=1
    print('Verified ReWorld desktop clients:',matched)
    sys.exit(0 if matched==1 else 1)
