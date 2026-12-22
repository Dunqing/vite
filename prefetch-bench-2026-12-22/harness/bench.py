#!/usr/bin/env python3
"""bench.py rounds <suite> <cold|warm> <first> <last> [sides]   round 0 = warm-up, discarded
   bench.py count <suite> <state> <side> [stock]                  one instrumented run, counts prefetches
Sides differ only in the Vite build that every vite@* package in the project's pnpm store points to."""
import glob, json, os, re, shutil, subprocess, sys, time, uuid
W = '/home/user/bench'; H = W + '/h'; CG = '/sys/fs/cgroup/cpuacct'
SIDES = {'A': ('52ae00d4', 0, 0), 'A2': ('52ae00d4', 0, 0), 'B': ('a8eef385', 1, 0), 'D': ('ca1db9dcd', 1, 1), 'N': (None, 1, 1), 'F': ('a8eef385', 1, 0)}
V = './node_modules/.bin/vitest'
N22, N24 = '/opt/node22/bin', '/opt/node24/bin'
# suite: project dir, node, [(cwd, command, extra env)]
SUITES = {
 'vinext-unit': ('saas', N22, [('.', [V, 'run', '--config', 'vitest.unit.config.ts'])]),
 'vinext-integration': ('saas', N22, [('.', ['node', 'scripts/run-integration-tests.mjs'])]),
 'svelte.dev': ('svelte', N24, [(d, [V, 'run']) for d in ('apps/svelte.dev', 'packages/repl', 'packages/site-kit')]),
 'elk': ('elk', N24, [('.', [V, 'run'])]),
 'react-router': ('rr', N24, [('.', [V, 'run'])]),
 'tanstack': ('tanstack', N22, [('.', [V, 'run', '--config', 'vitest.chat.config.ts'])]),
}
def sh(*a, **k): return subprocess.run(a, check=True, capture_output=True, text=True, **k).stdout.strip()
def link(proj, side):
    t = f'{W}/vite-{side}/packages/vite'
    ds = [d for d in glob.glob(f'{W}/{proj}/node_modules/.pnpm/vite@*/node_modules')]
    assert ds
    for d in ds:
        p = d + '/vite'
        if not os.path.islink(p): os.rename(p, p + '.orig')
        else: os.unlink(p)
        os.symlink(t, p)
def verify(proj, dirs, side, stock):
    want, pf, d = SIDES[side]; root = f'{W}/vite-{side}/packages/vite'
    for c in dirs:
        vt = os.path.realpath(f'{W}/{proj}/{c}/node_modules/vitest')
        got = sh('node', '-e', "console.log(require('fs').realpathSync(require.resolve('vite/module-runner',{paths:[process.argv[1]]})))", vt)
        assert got == root + '/dist/node/module-runner.js', got
        n = sum(open(f).read().count('staticImports') for f in glob.glob(vt + '/dist/chunks/*.js'))
        assert (n == 0) == bool(stock), ('vitest patch', n)
    s = open(root + '/dist/node/module-runner.js').read()
    assert ('prefetchImports' in s) == bool(pf) and ('hmrGeneration' in s) == bool(d)
    if want: assert sh('git', '-C', root, 'rev-parse', 'HEAD').startswith(want)
def run(suite, state, side, label, stock=False, count=False):
    proj, node, cmds = SUITES[suite]; app = f'{W}/{proj}'
    link(proj, side); verify(proj, [c for c, _ in cmds], side, stock)
    # own optimizer/results cache per side, kept between rounds
    vc = f'{W}/vcache/{suite}/{state}/{side}'
    rec = dict(suite=suite, state=state, side=side, label=label, wall=0, cpu=0, exit=[], tests=[], files=[], failed=[], load0=os.getloadavg()[0])
    out = f'{W}/out/{suite}/{state}'; os.makedirs(out, exist_ok=True)
    env = {k: v for k, v in os.environ.items() if 'proxy' not in k.lower() and not k.startswith('CLAUDE')}
    env.update(PATH=f'{node}:' + env['PATH'], CI='', NO_COLOR='1', FORCE_COLOR='0'); env.pop('CI')
    env['PFLOG'] = W + '/out/pf.log'
    if count: open(env['PFLOG'], 'w').close()
    if suite == 'vinext-integration': env['CLOUDFLARE_VITE_FORCE_LOCAL'] = 'true'
    for i, (c, cmd) in enumerate(cmds):
        cwd = f'{app}/{c}'; n = os.path.basename(os.path.normpath(cwd))
        link_ = cwd + '/node_modules/.vite'; tgt = f'{vc}/{n}'; os.makedirs(tgt, exist_ok=True)
        if os.path.islink(link_): os.unlink(link_)
        elif os.path.exists(link_): shutil.rmtree(link_)
        os.symlink(tgt, link_)
        cmd = list(cmd)
        if state == 'warm':
            if cmd[0] == 'node': cmd[1] = 'scripts/run-integration-tests.warm.mjs'; env['FSMC'] = f'{W}/fsmc/{suite}/{side}'
            else: cmd += ['--experimental.fsModuleCache', f'--experimental.fsModuleCachePath={W}/fsmc/{suite}/{side}/{n}']
        g = f'{CG}/bench-{uuid.uuid4().hex[:8]}'; os.mkdir(g)
        log = f'{out}/{label}-{side}-{i}.log'
        # new network namespace with loopback only: no remote cache, telemetry or registry can be reached
        inner = f'echo $$ > {g}/tasks; exec unshare -n sh -c \'/usr/bin/python3 -I {H}/loup.py; exec "$@"\' _ "$@"'
        with open(log, 'w') as f:
            t = time.monotonic()
            p = subprocess.run(['sh', '-c', inner, '_', *cmd], cwd=cwd, env=env, stdout=f, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, timeout=1200)
            rec['wall'] += time.monotonic() - t
        rec['cpu'] += int(open(g + '/cpuacct.usage').read()) / 1e9
        for _ in range(50):
            if not open(g + '/tasks').read().strip(): break
            time.sleep(.1)
        try: os.rmdir(g)
        except OSError: rec['leftover'] = True
        txt = re.sub(r'\x1b\[[0-9;]*m', '', open(log).read())
        rec['exit'].append(p.returncode)
        rec['tests'].append((re.findall(r'^ +Tests +(.*)$', txt, re.M) or ['?'])[-1])
        rec['files'].append((re.findall(r'^ +Test Files +(.*)$', txt, re.M) or ['?'])[-1])
        rec['failed'] += sorted(set(re.findall(r'^ FAIL +(.*)$', txt, re.M)))
        if count: rec['prefetches'] = rec.get('prefetches', 0) + txt.count('@@PF@@')
    if count: rec['prefetches'] += open(env['PFLOG']).read().count('@@PF@@')
    rec['at'] = time.strftime('%FT%TZ', time.gmtime())
    with open(f'{W}/out/' + ('count.jsonl' if count else os.environ.get('RES','results.jsonl')), 'a') as f: f.write(json.dumps(rec) + '\n')
    print(label, suite, state, side, f"wall {rec['wall']:.2f} cpu {rec['cpu']:.2f}", rec['exit'], rec['tests'], rec['files'], 'failed', len(rec['failed']), 'pf', rec.get('prefetches', ''), flush=True)
def patch(proj, dirs, stock):
    for vt in {os.path.realpath(f'{W}/{proj}/{c}/node_modules/vitest') for c in dirs}:
        subprocess.run(['node', f'{H}/patch-{proj}.mjs', vt] + (['--revert'] if stock else []), check=True, capture_output=True)
a = sys.argv[1:]
proj, _, cmds = SUITES[a[1]]; dirs = [c for c, _ in cmds]
if a[0] == 'rounds':
    sides = a[5].split(',') if len(a) > 5 else ['A', 'A2', 'B', 'D']
    patch(proj, dirs, False)
    for r in range(int(a[3]), int(a[4]) + 1):
        k = r % len(sides); o = sides[k:] + sides[:k]
        if (r // len(sides)) % 2: o = o[::-1]
        for s in o: run(a[1], a[2], s, f'r{r}')
else:
    stock = 'stock' in a[4:]; patch(proj, dirs, stock)
    f = f'{W}/vite-{a[3]}/packages/vite/dist/node/module-runner.js'; o = open(f).read()
    new, n = re.subn(r'this\.debug\?\.\("\[module runner\] prefetching", url\)', '((globalThis.process?.versions?.workerd || globalThis.navigator?.userAgent === "Cloudflare-Workers") ? console.log("@@PF@@") : process.getBuiltinModule("node:fs").appendFileSync(process.env.PFLOG, "@@PF@@ "))', o)
    try:
        open(f, 'w').write(new); assert n == (1 if a[3] in 'BDN' else 0), n
        run(a[1], a[2], a[3], 'count-stock' if stock else 'count', stock, True)
    finally: open(f, 'w').write(o); patch(proj, dirs, False)
