# Rebuild the full benchmarks page: python3 build.py  -> vite-dev-loading-benchmarks.html
import pathlib
d = pathlib.Path(__file__).parent
t = (d / 'page.tmpl.html').read_text()
out = t.replace('__PHASES__', (d / 'phases.svg').read_text()).replace('__CUM__', (d / 'cumulative.svg').read_text())
(d / 'vite-dev-loading-benchmarks.html').write_text(out)
print('wrote', d / 'vite-dev-loading-benchmarks.html')
