export PATH=/opt/node24/bin:$PATH RUST_BACKTRACE=0; cd /home/user/rolldown; L=/home/user/w/gate2; mkdir -p $L
step() { local n=$1; shift; ( "$@" ) > $L/$n.log 2>&1; echo "$n exit $?"; }
echo "rev $(git rev-parse --short=8 HEAD)"
step fmt cargo fmt --all --check
step clippy cargo clippy --workspace --all-targets --all-features -- --deny warnings
step check cargo check --workspace --all-features --all-targets --locked
step rust-rolldown cargo test -p rolldown -- hmr lazy dev_mode
step rust-dev cargo test -p rolldown_dev --all-features
step rust-common cargo test -p rolldown_common -p rolldown_plugin_lazy_compilation
echo GATE-DONE
