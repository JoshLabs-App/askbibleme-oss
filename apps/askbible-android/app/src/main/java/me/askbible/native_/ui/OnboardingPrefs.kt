package me.askbible.native_.ui

import android.content.Context

/**
 * 欢迎页只出一次。
 *
 * 原生欢迎 / 登录界面已移除（D-388，2026-12-14：Apple / Google 登录已删，只剩邮箱登录），
 * 但「首次进入」这个标记还在用：登录成功后由 App 写入，避免每次冷启都再问一次。
 */
object OnboardingPrefs {
    private const val FILE = "onboarding"
    private const val KEY = "onboardingCompleted"

    fun completed(context: Context): Boolean =
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).getString(KEY, null) == "1"

    fun complete(context: Context) {
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit().putString(KEY, "1").apply()
    }
}
