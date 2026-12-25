#!/bin/bash
# Run by cPanel's "Deploy HEAD Commit" button.
# Copies the app into public_html/dashboard. An existing config.php there is never touched.
set -eu
from=$(cd "$(dirname "$0")" && pwd -P)
home=~
to="$home/public_html/dashboard"
mkdir -p "$to"
to=$(cd "$to" && pwd -P)
if [ "$from" = "$to" ]; then
    echo "The code is already in $to. Nothing to copy."
    exit 0
fi
cp -R "$from/.htaccess" "$from/README.md" "$from/config.sample.php" "$from/public" "$from/src" "$from/cron" "$to/"
echo "Copied to $to"
