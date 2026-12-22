#!/bin/bash
# offline.sh <cmd...>: run in a fresh network namespace (loopback only), proxy env removed
exec unshare -n bash -c 'python3 -I /home/user/w/scripts/loup.py; for v in $(env | grep -i "proxy" | cut -d= -f1); do unset $v; done; exec "$@"' _ "$@"
