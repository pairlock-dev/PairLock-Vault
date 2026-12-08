#!/usr/bin/env bash
# End-to-end test on a local anvil chain: deploy, commit, deposit, withdraw, leaked-secret replay,
# top-up, close, reopen. Needs anvil + forge + cast on PATH and the CLI built (cargo build --release in cli/).
# Uses anvil's built-in public test accounts; never use these keys anywhere else.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd)
CLI="$ROOT/cli/target/release/pairlock"
[ -x "$CLI" ] || CLI="$CLI.exe"
PORT=${E2E_PORT:-8546}
RPC=http://127.0.0.1:$PORT
WORK=$(mktemp -d)
export PAIRLOCK_DIR="$WORK/.pairlock" PAIRLOCK_PASSWORD="e2e-password-123" RPC_URL=$RPC

# anvil default accounts 0 (deployer), 1 (depositor), 2 (recipient), 3 (bystander)
DEPLOYER_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
DEP=0x70997970C51812dc3A010C7d01b50e0d17dc79C8
DEP_KEY=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d
RCP=0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC
OTHER=0x90F79bf6EB2c4f870365E785982E1f101E93b906

anvil --silent --port "$PORT" &
ANVIL=$!
trap 'kill $ANVIL 2>/dev/null; rm -rf "$WORK"' EXIT
for _ in $(seq 50); do cast chain-id --rpc-url $RPC >/dev/null 2>&1 && break; sleep 0.2; done

step() { printf '\n\033[1;34m== %s\033[0m\n' "$*"; }
fail() { printf '\033[1;31mFAIL: %s\033[0m\n' "$*"; exit 1; }
field() { sed -n "s/^ *$1 *//p" | head -1; } # value after a label
send() { cast send "$VAULT" "$@" --private-key $DEP_KEY --rpc-url $RPC >/dev/null; }
py() { python3 -c "$1" 2>/dev/null || python -c "$1"; }

step "deploy"
VAULT=$(cd contracts && forge script script/Deploy.s.sol --rpc-url $RPC --broadcast --private-key $DEPLOYER_KEY 2>&1 | sed -n 's/.*Vault deployed at *//p' | tr -d ' ')
[ -n "$VAULT" ] || fail "deploy"
echo "vault $VAULT"
export VAULT

step "commit: a 4-link record paying the recipient"
OUT=$("$CLI" commit --depositor $DEP --recipient $RCP --length 4)
echo "$OUT"
REC=$(echo "$OUT" | field "record:")
C0=$(echo "$OUT" | field "commitment:")
grep -q encrypted_seed "$REC" || fail "record is not encrypted"
grep -q '"seed"' "$REC" && fail "plain seed in an encrypted record"

step "deposit 1 ETH"
send "depositAndCommit(bytes32)" $C0 --value 1ether
"$CLI" status --record "$REC" | tee "$WORK/s0"
grep -q "ready_to_withdraw: yes" "$WORK/s0" || fail "not ready after deposit"
grep -q "link 1 of 4" "$WORK/s0" || fail "wrong link"

step "commit refuses a second account"
"$CLI" commit --depositor $DEP >/dev/null 2>&1 && fail "second commit allowed"

step "wrong password is refused"
PAIRLOCK_PASSWORD=wrong "$CLI" encode-withdraw --record "$REC" --amount 1 >/dev/null 2>&1 && fail "wrong password accepted"

step "withdraw 0.4 ETH in one transaction"
OUT=$("$CLI" encode-withdraw --record "$REC" --amount 0.4ether)
echo "$OUT"
W0=$(echo "$OUT" | field "data:")
BEFORE=$(cast balance $RCP --rpc-url $RPC)
send "$W0"
GOT=$(py "print($(cast balance $RCP --rpc-url $RPC)-$BEFORE)")
[ "$GOT" = "400000000000000000" ] || fail "recipient got $GOT"

step "the spent secret is public now: replaying it fails"
cast send "$VAULT" "$W0" --private-key $DEP_KEY --rpc-url $RPC >/dev/null 2>&1 && fail "replay accepted"

step "offline encoding (no RPC, --nonce) of link 2"
W1=$(env -u RPC_URL "$CLI" encode-withdraw --record "$REC" --amount 0.1ether --nonce 1 | tee "$WORK/w1" | field "data:")
grep -q "link: *2 of 4" "$WORK/w1" || fail "offline encode"

step "link 2's secret leaks before it is mined: a key holder cannot redirect it"
SALT1=0x${W1:10:64}
NEXT1=0x${W1:202:64}
for args in "$OTHER 1 $NEXT1 false" "$OTHER 0 $NEXT1 true" "$RCP 1 0x$(printf '%064d' 7) false"; do
  # shellcheck disable=SC2086
  cast send "$VAULT" "withdraw(bytes32,address,uint256,bytes32,bool)" $SALT1 $args     --private-key $DEP_KEY --rpc-url $RPC >/dev/null 2>&1 && fail "accepted: $args"
done
BEFORE=$(cast balance $RCP --rpc-url $RPC)
send "$W1"
GOT=$(py "print($(cast balance $RCP --rpc-url $RPC)-$BEFORE)")
[ "$GOT" = "100000000000000000" ] || fail "link 2 paid $GOT"

step "top up 0.5 ETH"
TOP=$("$CLI" top-up --record "$REC" | field "data:")
send "$TOP" --value 0.5ether
[ "$(cast balance $VAULT --rpc-url $RPC)" = "1000000000000000000" ] || fail "top-up"

step "too large an amount is refused before signing"
"$CLI" encode-withdraw --record "$REC" --amount 5ether >/dev/null 2>&1 && fail "over-balance encoded"

step "close the account (pays everything to the recipient)"
BEFORE=$(cast balance $RCP --rpc-url $RPC)
send "$("$CLI" encode-withdraw --record "$REC" --close | field "data:")"
GOT=$(py "print($(cast balance $RCP --rpc-url $RPC)-$BEFORE)")
[ "$GOT" = "1000000000000000000" ] || fail "close paid $GOT"
"$CLI" status --vault $VAULT --depositor $DEP | tee "$WORK/s1"
grep -q "active: *no" "$WORK/s1" || fail "account still active"
[ "$(cast balance $VAULT --rpc-url $RPC)" = "0" ] || fail "vault not empty"
"$CLI" encode-withdraw --record "$REC" --amount 1 >/dev/null 2>&1 && fail "closed record encoded"

step "reopen with a new record at nonce 3"
OUT=$("$CLI" commit --depositor $DEP --length 2)
REC2=$(echo "$OUT" | field "record:")
echo "$REC2" | grep -q -- "-n3.json" || fail "new record not at nonce 3"
send "depositAndCommit(bytes32)" "$(echo "$OUT" | field "commitment:")" --value 0.2ether
send "$("$CLI" encode-withdraw --record "$REC2" --amount 0.1ether | field "data:")"
OUT=$("$CLI" encode-withdraw --record "$REC2" --amount 0.1ether)
echo "$OUT" | grep -q "last link" || fail "last link not detected"
send "$(echo "$OUT" | field "data:")"
"$CLI" status --vault $VAULT --depositor $DEP | grep -q "active: *no" || fail "last link did not close"
[ "$(cast balance $VAULT --rpc-url $RPC)" = "0" ] || fail "vault not empty"

printf '\n\033[1;32mE2E OK\033[0m\n'
