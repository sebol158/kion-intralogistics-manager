# KION Intralogistics Manager — Apple (iOS / iPadOS / macOS)

This folder contains the native SwiftUI + `WKWebView` Apple wrapper for **iPhone**, **iPad**, and **Mac**, featuring:
- Offline bundled game assets (`KIONWarehouse/www/`)
- Native `UserDefaults` save-slot & leaderboard persistence (`window.AppleHost`)
- Native haptic feedback (`UIImpactFeedbackGenerator` / `UINotificationFeedbackGenerator` on iOS, `NSHapticFeedbackManager` on macOS)
- Dark `#0C1015` launch screen, edge-to-edge Dynamic Island / Home Indicator safe-area support, and universal AppIcon assets

## Option 1 — Instant Install on iPhone, iPad, or Mac (No Xcode Required)
1. Open the hosted game in **Safari**: `https://sebol158.github.io/kion-intralogistics-manager/`
2. **iPhone / iPad:** Tap **Share** -> **Add to Home Screen** -> **Add**.
3. **Mac (macOS Sonoma+):** In Safari, click **File -> Add to Dock...**.
4. Plays full-screen and **100% offline** via the bundled Service Worker (`sw.js`) and Web App Manifest (`manifest.webmanifest`).

## Option 2 — Build Native iOS / macOS App in Xcode (on macOS)
```bash
cd ios
./sync_www.sh
brew install xcodegen   # one-time, if not already installed
xcodegen generate
open KIONWarehouse.xcodeproj
```
Then select **KIONWarehouse-iOS** (iPhone/iPad) or **KIONWarehouse-macOS** (Mac), pick your Signing Team in **Signing & Capabilities**, and press **Run (⌘R)**.

## Option 3 — Automated Cloud Builds (GitHub Actions)
The workflow `.github/workflows/build-apple.yml` automatically builds on `macos-latest` and uploads:
- `KION-Intralogistics-Manager-iOS-unsigned.ipa` (installable with AltStore, SideStore, or Sideloadly)
- `KION-Intralogistics-Manager-macOS.zip` (containing `KION Warehouse.app`)
