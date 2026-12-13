# KION Intralogistics Manager

Real-time warehouse logistics tycoon built around KION Group brands (**Baoli**, **STILL**, **Linde MH**, and **Dematic iQ / iGo AGVs**). Includes a **9-Step Interactive Spotlight Tutorial** (Guided Academy) and a **7-Day Executive Profit Challenge** with an Executive Ladder Board.

## Play & Install

- **Play Online (Web, iPhone, iPad, Mac & Android):** [https://sebol158.github.io/kion-intralogistics-manager/](https://sebol158.github.io/kion-intralogistics-manager/)
- **Download Android APK:** [https://sebol158.github.io/kion-intralogistics-manager/downloads/kion-intralogistics-manager.apk](https://sebol158.github.io/kion-intralogistics-manager/downloads/kion-intralogistics-manager.apk)

## Apple (iPhone, iPad & Mac)

### Instant Offline App (Recommended — No Xcode Needed)
1. Open [https://sebol158.github.io/kion-intralogistics-manager/](https://sebol158.github.io/kion-intralogistics-manager/) in **Safari**.
2. **iPhone / iPad:** Tap the **Share** button -> **Add to Home Screen** -> **Add**.
3. **Mac (macOS Sonoma+):** In Safari, choose **File -> Add to Dock...**.
4. Launch **KION Manager** from your Home Screen or Dock — runs full-screen and **100% offline** via the Service Worker (`sw.js`) and Web App Manifest (`manifest.webmanifest`), with safe-area notch/Dynamic Island support, touch-scaled warehouse hit-testing, pinch-to-zoom, and 3-state mobile layout switching (`Map | Split | Panel`).

### Native Xcode / Swift App (`ios/`)
The [`ios/`](ios/) directory contains a native SwiftUI + `WKWebView` project targeting **iOS 15+**, **iPadOS 15+**, and **macOS 13+** with native `UserDefaults` persistence (`window.AppleHost`), native haptics, and offline bundled assets. See [`ios/README.md`](ios/README.md) to build locally in Xcode or download unsigned `.ipa` / macOS `.app` builds from GitHub Actions.

## Android Installation

1. Download `kion-intralogistics-manager.apk` on your Android phone or tablet (Android 7.0+ / API 24–35).
2. Tap the `.apk` file in **Files** or **Downloads** and allow **Install unknown apps** for your browser or file manager if prompted.
3. Launch **KION Warehouse** — works completely offline with auto-save (`SharedPreferences`), haptic feedback, pinch-to-zoom, and responsive portrait/landscape touch layouts.
