"""One-time server-local migration. Never print the URL."""
import os,subprocess,sys
from pathlib import Path
from budget import validate_url
def migrate():
    os.umask(0o077)
    folder=Path('/etc/reworld')
    folder.mkdir(mode=0o700,exist_ok=True)
    if folder.is_symlink() or folder.stat().st_uid!=0 or folder.stat().st_mode&0o077:
        raise ValueError()
    value=subprocess.check_output(['docker','exec','epk-retail-powerlens-mvp-powerlens-backend-1','printenv','POWERLENS_WECOM_WEBHOOK_URL'],stderr=subprocess.DEVNULL).decode().strip()
    validate_url(value)
    path=folder/'wecom.url'
    if not path.exists():
        with path.open('x') as f:f.write(value+'\n')
    if path.is_symlink() or path.stat().st_uid!=0 or path.stat().st_mode&0o077 or path.read_text().strip()!=value:
        raise ValueError()
    print('verified independent configuration, same value')
try:migrate()
except Exception:sys.exit('configuration copy failed')
