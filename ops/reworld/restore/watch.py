"""One-way status feed, only while a local owner is watching."""
import json,time
from pathlib import Path
root=Path(__file__).resolve().parent
last=None
for i in range(1800):
    try:
        state=json.loads((root/'state.json').read_text(encoding='utf-8'))
        status=json.loads((root/'status.json').read_text(encoding='utf-8'))
        event=(state['best'],state['number'],status['phase'])
        if event!=last or i%10==0:
            print(json.dumps(event),flush=True)
            last=event
    except (OSError,ValueError):pass
    time.sleep(2)
