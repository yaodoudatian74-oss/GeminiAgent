# NOTE AI COMPANY ULTIMATE — Android APK

本アプリをスマホ単体で動く Android アプリ(APK)にするための Capacitor ラッパーです。

## 仕組み(正直な設計)
Node サーバーは APK 内では動かないため、**サーバー機能を端末内で動くエンジンに移植したスタンドアロン版**を
WebView(Capacitor)で動かします。

- 永続化: 端末内の localStorage（アプリ内に保存）
- AI: 端末から直接 Gemini API を呼び出し(`CapacitorHttp` でCORS回避)。**APIキーは端末内にのみ保存**し、APKバイナリには埋め込みません。
- 社員/会議/リサーチ→企画→執筆/品質検査/画像(SVG)/公開承認/分析/スケジュール/ナレッジ 等、Webアプリと同じ全機能が動作します。

## ビルド方法
前提: JDK 17+ / Android SDK(`platforms;android-34`, `build-tools;34.0.0`) / 環境変数 `ANDROID_SDK_ROOT`

```bash
cd apk
bash build-apk.sh
# => dist-apk/NOTE-AI-COMPANY-ULTIMATE-v0.1-debug.apk
```

Android SDK が未導入の場合(Linux例):
```bash
mkdir -p ~/android-sdk/cmdline-tools && cd ~/android-sdk/cmdline-tools
curl -fsSLO https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
unzip -q commandlinetools-linux-11076708_latest.zip && mv cmdline-tools latest
yes | latest/bin/sdkmanager --sdk_root=$HOME/android-sdk --licenses
latest/bin/sdkmanager --sdk_root=$HOME/android-sdk "platform-tools" "platforms;android-34" "build-tools;34.0.0"
export ANDROID_SDK_ROOT=$HOME/android-sdk
```

## インストール(社長の端末へ)
生成された `app-debug.apk` を Android 端末に転送し、「提供元不明のアプリ」を許可してインストールします。
初回起動後、アプリ内の「API設定」で Gemini APIキーを登録すると AI 社員が稼働します。

> これは **debug署名** のAPKです(動作確認・自己利用向け)。Google Playなどへの配布には別途リリース署名が必要です。
