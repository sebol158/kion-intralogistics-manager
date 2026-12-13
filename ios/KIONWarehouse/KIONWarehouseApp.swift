import SwiftUI

@main
struct KIONWarehouseApp: App {
    @StateObject private var bridge = KIONWebBridge()
    @Environment(\.scenePhase) private var scenePhase

    private let appBackground = Color(red: 12.0 / 255.0, green: 16.0 / 255.0, blue: 21.0 / 255.0)

    var body: some Scene {
        WindowGroup {
            ZStack {
                appBackground.ignoresSafeArea()
                GameWebView(bridge: bridge)
                    .ignoresSafeArea()
            }
            #if os(macOS)
            .frame(minWidth: 980, minHeight: 680)
            #endif
            .preferredColorScheme(.dark)
            .onChange(of: scenePhase) { newPhase in
                if newPhase == .inactive || newPhase == .background {
                    bridge.flushSave()
                }
            }
            #if os(macOS)
            .onReceive(NotificationCenter.default.publisher(for: NSApplication.willTerminateNotification)) { _ in
                bridge.flushSave()
            }
            #endif
        }
        #if os(macOS)
        .defaultSize(width: 1280, height: 800)
        #endif
    }
}
