import fcntl,os
from budget import checkpoint,wecom,ROOT
def resume(root=ROOT,check=checkpoint,configured=wecom):
    with (root/'lock').open('a') as lock:
        try:fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:return
        state=check()
        if state['stopped']:
            if not state['notified']:raise RuntimeError('notification pending')
            return
        if not configured():raise RuntimeError('notification not configured')
        for path in sorted((root/'deferred').glob('*.json')):
            path.replace(root/'inbox'/path.name)
if __name__=='__main__':
    os.umask(0o077)
    resume()
