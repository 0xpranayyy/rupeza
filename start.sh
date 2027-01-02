#!/bin/bash
# Starts the sandbox server and opens the iPhone app in Xcode. On a Mac, run: bash start.sh
set -euo pipefail
cd "$(dirname "$0")"
settings=apps/server/.env

stop() {
  echo "$1"
  exit 1
}

command -v node >/dev/null || stop "Install Node from https://nodejs.org first, then run this again."
node -e 'const [a, b] = process.versions.node.split("."); process.exit(a > 22 || (a == 22 && b >= 13) ? 0 : 1)' ||
  stop "Your Node is too old. Install the latest from https://nodejs.org, then run this again."

if [ ! -f "$settings" ]; then
  echo "Your Razorpay TEST key is needed once. It stays on this Mac."
  read -r -p "Key ID (starts with rzp_test_): " id
  [[ "$id" =~ ^rzp_test_[A-Za-z0-9]+$ ]] || stop "That isn't a test key. Nothing was saved."
  read -r -s -p "Key Secret (hidden as you paste): " secret
  echo
  [[ "$secret" =~ ^[A-Za-z0-9]+$ ]] || stop "That doesn't look like a key secret. Nothing was saved."
  read -r -p "Customer Identifier: " account
  [[ "$account" =~ ^[A-Za-z0-9]+$ ]] || stop "That doesn't look like a Customer Identifier. Nothing was saved."
  (
    umask 077
    cat >"$settings" <<EOF
RUPEZA_MODE=sandbox
DATABASE_PATH=./rupeza.sqlite
WEBHOOK_SECRET=$(node -p 'require("crypto").randomBytes(32).toString("hex")')
RAZORPAY_KEY_ID=$id
RAZORPAY_KEY_SECRET=$secret
RAZORPAY_ACCOUNT_NUMBER=$account
EOF
  )
fi

echo "Getting things ready. The first time takes a few minutes."
npm install --no-audit --no-fund --loglevel=error
open apps/ios/Rupeza.xcodeproj || echo "Install Xcode from the App Store, then open apps/ios/Rupeza.xcodeproj."
if curl -fs http://localhost:8787/health >/dev/null; then
  echo "The server is already running in another window. Choose an iPhone simulator in Xcode and press the play button."
  exit 0
fi
echo
echo "The server is starting. Keep this window open. Press Control and C to stop it."
echo "In Xcode, choose an iPhone simulator and press the play button."
npm run server
