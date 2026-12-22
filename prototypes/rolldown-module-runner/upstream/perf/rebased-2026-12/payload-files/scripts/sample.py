"""sample.py <out.json> <cmd...>: runs cmd; wall time, peak RSS of the main Vitest process, of the largest worker
and of all workers together, and the peak disk use of payload files (deleted but open ones included).
Sampled every 200 ms from /proc, over the descendants of cmd."""
import json, os, subprocess, sys, time, glob
out, cmd = sys.argv[1], sys.argv[2:]
PREFIX = 'vitest-rolldown-payloads-'
def stat(pid):
    try:
        s = open(f'/proc/{pid}/stat').read(); f = s[s.rindex(')') + 2:].split()
        return int(f[1]), int(f[21]) * 4
    except (OSError, ValueError): return None
t = time.monotonic(); p = subprocess.Popen(cmd)
main = worker = workers = disk = nfiles = samples = maxn = 0
while p.poll() is None:
    st = {int(d): s for d in os.listdir('/proc') if d.isdigit() and (s := stat(d))}
    kids = [k for k, (pp, _) in st.items() if pp == p.pid]
    if p.pid in st: main = max(main, st[p.pid][1])
    rss = [st[k][1] for k in kids]
    if rss: worker = max(worker, max(rss)); workers = max(workers, sum(rss)); maxn = max(maxn, len(rss))
    seen = {}
    for f in glob.glob(f'/tmp/{PREFIX}*/*'):
        try: s = os.stat(f); seen[s.st_ino] = s.st_size
        except OSError: pass
    for k in [p.pid, *kids]:
        try:
            for fd in os.scandir(f'/proc/{k}/fd'):
                try:
                    if PREFIX in os.readlink(fd.path): s = os.stat(fd.path); seen[s.st_ino] = s.st_size
                except OSError: pass
        except OSError: pass
    disk = max(disk, sum(seen.values())); nfiles = max(nfiles, len(seen)); samples += 1
    time.sleep(0.2)
json.dump(dict(exit=p.returncode, wallMs=round((time.monotonic() - t) * 1000), mainKB=main, workerKB=worker,
               workersKB=workers, maxWorkers=maxn, diskBytes=disk, diskFiles=nfiles, samples=samples), open(out, 'w'))
sys.exit(p.returncode)
