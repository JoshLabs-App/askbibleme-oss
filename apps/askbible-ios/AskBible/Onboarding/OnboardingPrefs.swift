import Foundation

/// 欢迎页只出一次（RN `onboardingCompleted`）。
/// 原生欢迎 / 登录界面已移除（D-388，2026-12-14：Apple / Google 登录已删，只剩邮箱登录），
/// 但「首次进入」这个标记还在用：登录成功后由 App 写入，避免每次冷启都再问一次。
enum OnboardingPrefs {
    private static let key = "onboardingCompleted"

    static var completed: Bool { UserDefaults.standard.string(forKey: key) == "1" }
    static func complete() { UserDefaults.standard.set("1", forKey: key) }
    static func reset() { UserDefaults.standard.removeObject(forKey: key) }
}
