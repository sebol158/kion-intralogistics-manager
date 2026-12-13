import SwiftUI
import WebKit
#if os(iOS)
import UIKit
#elseif os(macOS)
import AppKit
#endif

final class KIONWebBridge: NSObject, ObservableObject, WKScriptMessageHandler, WKNavigationDelegate {
    static let handlerName = "kionBridge"
    private static let saveKey = "kion_warehouse_save_v1"

    weak var webView: WKWebView?

    private static func jsStringLiteral(for value: String?) -> String {
        guard let value = value,
              let data = try? JSONSerialization.data(withJSONObject: [value], options: []),
              let arr = String(data: data, encoding: .utf8),
              arr.count >= 2 else {
            return "null"
        }
        return String(arr.dropFirst().dropLast())
    }

    func makeHostBridgeScript() -> WKUserScript {
        let initialLiteral = Self.jsStringLiteral(for: UserDefaults.standard.string(forKey: Self.saveKey))
        let source = """
        (function () {
          var cachedState = \(initialLiteral);
          function post(payload) {
            try {
              if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.\(Self.handlerName)) {
                window.webkit.messageHandlers.\(Self.handlerName).postMessage(payload);
              }
            } catch (_) {}
          }
          window.AppleHost = {
            loadState: function () {
              return cachedState;
            },
            saveState: function (serialized) {
              cachedState = String(serialized);
              post({ type: 'saveState', data: cachedState });
            },
            clearState: function () {
              cachedState = null;
              post({ type: 'clearState' });
            },
            haptic: function (kind) {
              post({ type: 'haptic', kind: String(kind || 'light') });
            }
          };
        })();
        """
        return WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true)
    }

    func flushSave() {
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript(
                "window.KION && typeof window.KION.flushSave === 'function' && window.KION.flushSave();",
                completionHandler: nil
            )
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == Self.handlerName,
              let body = message.body as? [String: Any],
              let type = body["type"] as? String else {
            return
        }

        switch type {
        case "saveState":
            if let data = body["data"] as? String {
                UserDefaults.standard.set(data, forKey: Self.saveKey)
            }
        case "clearState":
            UserDefaults.standard.removeObject(forKey: Self.saveKey)
        case "haptic":
            let kind = (body["kind"] as? String) ?? "light"
            triggerHaptic(kind: kind)
        default:
            break
        }
    }

    private func triggerHaptic(kind: String) {
        #if os(iOS)
        DispatchQueue.main.async {
            if kind == "success" {
                let gen = UINotificationFeedbackGenerator()
                gen.prepare()
                gen.notificationOccurred(.success)
            } else {
                let gen = UIImpactFeedbackGenerator(style: .light)
                gen.prepare()
                gen.impactOccurred()
            }
        }
        #elseif os(macOS)
        DispatchQueue.main.async {
            NSHapticFeedbackManager.defaultPerformer.perform(.generic, performanceTime: .now)
        }
        #endif
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }
        if url.isFileURL || url.scheme == "about" {
            decisionHandler(.allow)
            return
        }
        if url.scheme == "https" || url.scheme == "http" {
            #if os(iOS)
            UIApplication.shared.open(url)
            #elseif os(macOS)
            NSWorkspace.shared.open(url)
            #endif
        }
        decisionHandler(.cancel)
    }
}

private func makeConfiguredWebView(bridge: KIONWebBridge) -> WKWebView {
    let config = WKWebViewConfiguration()
    let ucc = WKUserContentController()
    ucc.addUserScript(bridge.makeHostBridgeScript())
    ucc.add(bridge, name: KIONWebBridge.handlerName)
    config.userContentController = ucc
    config.mediaTypesRequiringUserActionForPlayback = []
    #if os(iOS)
    config.allowsInlineMediaPlayback = true
    #endif

    let webView = WKWebView(frame: .zero, configuration: config)
    webView.navigationDelegate = bridge
    webView.allowsBackForwardNavigationGestures = false
    webView.allowsLinkPreview = false
    bridge.webView = webView

    #if os(iOS)
    let darkBg = UIColor(red: 12.0 / 255.0, green: 16.0 / 255.0, blue: 21.0 / 255.0, alpha: 1.0)
    webView.isOpaque = false
    webView.backgroundColor = darkBg
    webView.underPageBackgroundColor = darkBg
    webView.scrollView.backgroundColor = darkBg
    webView.scrollView.bounces = false
    webView.scrollView.isScrollEnabled = false
    webView.scrollView.contentInsetAdjustmentBehavior = .never
    webView.scrollView.showsVerticalScrollIndicator = false
    webView.scrollView.showsHorizontalScrollIndicator = false
    #elseif os(macOS)
    let darkBg = NSColor(red: 12.0 / 255.0, green: 16.0 / 255.0, blue: 21.0 / 255.0, alpha: 1.0)
    webView.underPageBackgroundColor = darkBg
    #endif

    if let indexURL = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "www") {
        let wwwDir = indexURL.deletingLastPathComponent()
        webView.loadFileURL(indexURL, allowingReadAccessTo: wwwDir)
    }
    return webView
}

#if os(iOS)
struct GameWebView: UIViewRepresentable {
    @ObservedObject var bridge: KIONWebBridge

    func makeUIView(context: Context) -> WKWebView {
        makeConfiguredWebView(bridge: bridge)
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    static func dismantleUIView(_ uiView: WKWebView, coordinator: ()) {
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: KIONWebBridge.handlerName)
        uiView.navigationDelegate = nil
    }
}
#elseif os(macOS)
struct GameWebView: NSViewRepresentable {
    @ObservedObject var bridge: KIONWebBridge

    func makeNSView(context: Context) -> WKWebView {
        makeConfiguredWebView(bridge: bridge)
    }

    func updateNSView(_ nsView: WKWebView, context: Context) {}

    static func dismantleNSView(_ nsView: WKWebView, coordinator: ()) {
        nsView.configuration.userContentController.removeScriptMessageHandler(forName: KIONWebBridge.handlerName)
        nsView.navigationDelegate = nil
    }
}
#endif
