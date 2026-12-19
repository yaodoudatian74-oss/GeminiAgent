#!/usr/bin/env bash
# NOTE AI COMPANY ULTIMATE - Android APK ビルドスクリプト
# 前提: JDK 17+ / Android SDK (platforms;android-34, build-tools;34.0.0) / 環境変数 ANDROID_SDK_ROOT
# 使い方: apk/ ディレクトリで  bash build-apk.sh
set -euo pipefail
cd "$(dirname "$0")"
ROOT=".."
: "${ANDROID_SDK_ROOT:=$HOME/android-sdk}"
export ANDROID_SDK_ROOT ANDROID_HOME="$ANDROID_SDK_ROOT"

echo "== 1. Capacitor依存のインストール =="
npm install --no-workspaces

echo "== 2. スタンドアロン版フロントのビルド (端末内エンジンを有効化) =="
( cd "$ROOT" && VITE_STANDALONE=1 npm run build --workspace web )

echo "== 3. ビルド成果物を www へ =="
rm -rf www && cp -r "$ROOT/web/dist" www

echo "== 4. Androidプロジェクト生成(初回のみ) =="
if [ ! -d android ]; then npx cap add android; fi

echo "== 5. Mavenリポジトリを許可ホスト(repo1.maven.org)に調整 =="
# 一部環境では repo.maven.apache.org が制限されるため repo1 を優先に追加
if ! grep -q "repo1.maven.org" android/build.gradle; then
  sed -i "s#mavenCentral()#maven { url 'https://repo1.maven.org/maven2/' }\n        mavenCentral()#g" android/build.gradle
fi

echo "== 6. web資産を同期 =="
npx cap sync android

echo "== 7. local.properties =="
echo "sdk.dir=$ANDROID_SDK_ROOT" > android/local.properties

echo "== 8. APKビルド(レート制限対策で最大6回リトライ) =="
cd android && chmod +x gradlew
for i in 1 2 3 4 5 6; do
  if ./gradlew assembleDebug --no-daemon --max-workers=1; then echo "BUILD OK"; break; fi
  echo "retry $i ..."; sleep 15
done

APK="app/build/outputs/apk/debug/app-debug.apk"
if [ -f "$APK" ]; then
  mkdir -p "../../dist-apk"
  cp "$APK" "../../dist-apk/NOTE-AI-COMPANY-ULTIMATE-v0.1-debug.apk"
  echo "完成: dist-apk/NOTE-AI-COMPANY-ULTIMATE-v0.1-debug.apk"
else
  echo "APKの生成に失敗しました。ログを確認してください。"; exit 1
fi
