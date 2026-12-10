# gate.sh: gate on the checked-out rolldown commit (debug binding)
export PATH=/opt/node24/bin:$PATH RUST_BACKTRACE=0; cd /home/user/rolldown; L=/home/user/w/gate3; mkdir -p $L
step() { local n=$1; shift; ( "$@" ) > $L/$n.log 2>&1; echo "$n exit $?"; }
echo "rev $(git rev-parse --short=8 HEAD)"
step fmt cargo fmt --all --check
step clippy cargo clippy --workspace --all-targets -- --deny warnings
step check cargo check --workspace --all-features --all-targets --locked
step rust-rolldown cargo test -p rolldown -- hmr lazy dev_mode
step rust-dev cargo test -p rolldown_dev --all-features
step rust-common cargo test -p rolldown_common -p rolldown_plugin_lazy_compilation
cd packages/rolldown
step binding node_modules/.bin/oxnode ./build-binding.ts
step build-node pnpm run build-node
cp src/*.node dist/
cd /home/user/rolldown
step test-dev-server vp run --filter @rolldown/test-dev-server build
cd packages/rolldown/tests
step test-main pnpm run test:main
step test-watcher pnpm run test:watcher
step test-types pnpm run test:types
cd /home/user/rolldown
step typos typos crates/rolldown_dev
step vpfmt vp fmt --check crates/rolldown_dev
echo GATE-DONE
