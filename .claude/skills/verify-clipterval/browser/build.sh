#!/usr/bin/env bash
# Builds the app's screens for a browser, with a pretend camera, database and video tools.
# Usage: build.sh <empty folder outside the repository>. Run `npm ci` in mobile first. Takes about a minute.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
app=$(cd "$here/../../../../mobile" && pwd)
mkdir -p "$1"
to=$(cd "$1" && pwd)
find "$to" -mindepth 1 -maxdepth 1 ! -name node_modules -exec rm -rf {} +
(cd "$app" && tar cf - --exclude=./node_modules --exclude=./android --exclude=./ios --exclude=./.expo --exclude=./dist .) | tar xf - -C "$to"
[ -e "$to/node_modules" ] || cp -al "$app/node_modules" "$to/node_modules" 2>/dev/null || cp -r "$app/node_modules" "$to/node_modules"
cp -r "$here/pretend" "$here/metro.config.js" "$to/"
cp "$here/still.tsx" "$to/src/components/still.tsx"
(cd "$(mktemp -d)" && npm pack --silent sql.js@1.17.0 >/dev/null && tar xf sql.js-*.tgz && cp package/dist/sql-asm.js "$to/pretend/")
sed -i 's/"output": "server"/"output": "single"/' "$to/app.json"
# The browser version of React Native has no useAnimatedValue.
sed -i -e 's/useAnimatedValue, //' -e "s/import { useEffect } from 'react';/import { useEffect, useState } from 'react';/" \
  -e 's/useAnimatedValue(0)/useState(() => new Animated.Value(0))[0]/' "$to/src/camera/setup-panel.tsx"
cd "$to" && EXPO_PUBLIC_SUPABASE_URL= EXPO_PUBLIC_SUPABASE_KEY= npx expo export -p web -c
