package com.kion.intralogistics;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.ActionMode;
import android.view.DisplayCutout;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

public class MainActivity extends Activity {

    private static final String PREFS_NAME = "kion_warehouse_prefs";
    private static final String KEY_SAVE = "kion_warehouse_save_v1";
    private static final int BG_DARK_COLOR = Color.parseColor("#0C1015");

    private FrameLayout rootLayout;
    private WebView webView;
    private long lastBackPressMs = 0L;
    private OnBackInvokedCallback backInvokedCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureWindowBeforeContent();

        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(BG_DARK_COLOR);
        rootLayout.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @SuppressWarnings("deprecation")
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                if (Build.VERSION.SDK_INT >= 30) {
                    android.graphics.Insets sys = insets.getInsets(
                            WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                    );
                    v.setPadding(sys.left, sys.top, sys.right, sys.bottom);
                    return insets.inset(sys.left, sys.top, sys.right, sys.bottom);
                }

                int left = insets.getSystemWindowInsetLeft();
                int top = insets.getSystemWindowInsetTop();
                int right = insets.getSystemWindowInsetRight();
                int bottom = insets.getSystemWindowInsetBottom();
                if (Build.VERSION.SDK_INT >= 28) {
                    DisplayCutout cutout = insets.getDisplayCutout();
                    if (cutout != null) {
                        left = Math.max(left, cutout.getSafeInsetLeft());
                        top = Math.max(top, cutout.getSafeInsetTop());
                        right = Math.max(right, cutout.getSafeInsetRight());
                        bottom = Math.max(bottom, cutout.getSafeInsetBottom());
                    }
                }
                v.setPadding(left, top, right, bottom);
                if (Build.VERSION.SDK_INT >= 29) {
                    return insets.inset(left, top, right, bottom);
                }
                if (Build.VERSION.SDK_INT >= 28) {
                    return insets.consumeSystemWindowInsets().consumeDisplayCutout();
                }
                return insets.consumeSystemWindowInsets();
            }
        });

        webView = new GameWebView(this);
        webView.setBackgroundColor(BG_DARK_COLOR);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setTextZoom(100);
        if (Build.VERSION.SDK_INT >= 33) {
            settings.setAlgorithmicDarkeningAllowed(false);
        }

        webView.addJavascriptInterface(new AndroidHostBridge(this), "AndroidHost");
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());

        rootLayout.addView(webView);
        setContentView(rootLayout);
        applySystemBarAppearance();
        rootLayout.requestApplyInsets();

        if (Build.VERSION.SDK_INT >= 33) {
            backInvokedCallback = new OnBackInvokedCallback() {
                @Override
                public void onBackInvoked() {
                    handleBackAction();
                }
            };
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    backInvokedCallback
            );
        }

        if (savedInstanceState == null || webView.restoreState(savedInstanceState) == null) {
            webView.loadUrl("file:///android_asset/www/index.html");
        }
    }

    @SuppressWarnings("deprecation")
    private void configureWindowBeforeContent() {
        Window window = getWindow();
        if (window == null) {
            return;
        }
        window.setBackgroundDrawable(new ColorDrawable(BG_DARK_COLOR));
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);

        if (Build.VERSION.SDK_INT >= 30 && Build.VERSION.SDK_INT < 35) {
            window.setDecorFitsSystemWindows(false);
            window.setStatusBarColor(Color.TRANSPARENT);
            window.setNavigationBarColor(Color.TRANSPARENT);
        } else if (Build.VERSION.SDK_INT < 30) {
            window.setStatusBarColor(BG_DARK_COLOR);
            window.setNavigationBarColor(BG_DARK_COLOR);
        }

        if (Build.VERSION.SDK_INT >= 29) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }
    }

    @SuppressWarnings("deprecation")
    private void applySystemBarAppearance() {
        Window window = getWindow();
        if (window == null) {
            return;
        }
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.setSystemBarsAppearance(
                        0,
                        WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                );
            }
        } else {
            View decor = window.getDecorView();
            int flags = decor.getSystemUiVisibility();
            flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) {
                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            decor.setSystemUiVisibility(flags);
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applySystemBarAppearance();
        if (rootLayout != null) {
            rootLayout.requestApplyInsets();
        }
    }

    private void handleBackAction() {
        if (webView == null) {
            finish();
            return;
        }
        webView.evaluateJavascript(
                "Boolean(window.KION && window.KION.handleAndroidBack && window.KION.handleAndroidBack())",
                value -> {
                    if (isFinishing() || isDestroyed()) {
                        return;
                    }
                    if ("true".equals(value)) {
                        lastBackPressMs = 0L;
                        return;
                    }
                    long now = System.currentTimeMillis();
                    if (now - lastBackPressMs < 2000L) {
                        finish();
                    } else {
                        lastBackPressMs = now;
                        Toast.makeText(MainActivity.this, "Press back again to exit", Toast.LENGTH_SHORT).show();
                    }
                }
        );
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (Build.VERSION.SDK_INT < 33) {
            handleBackAction();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.evaluateJavascript(
                    "if (window.KION && window.KION.flushSave) window.KION.flushSave();",
                    null
            );
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        applySystemBarAppearance();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && backInvokedCallback != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backInvokedCallback);
            backInvokedCallback = null;
        }
        if (webView != null) {
            ViewParent parent = webView.getParent();
            if (parent instanceof ViewGroup) {
                ((ViewGroup) parent).removeView(webView);
            }
            webView.removeJavascriptInterface("AndroidHost");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private static final class GameWebView extends WebView {
        GameWebView(Context context) {
            super(context);
        }

        private boolean isTextInputTarget() {
            HitTestResult hit = getHitTestResult();
            return hit != null && hit.getType() == HitTestResult.EDIT_TEXT_TYPE;
        }

        @Override
        public boolean performLongClick() {
            if (!isTextInputTarget()) {
                return true;
            }
            return super.performLongClick();
        }

        @Override
        public boolean performLongClick(float x, float y) {
            if (!isTextInputTarget()) {
                return true;
            }
            return super.performLongClick(x, y);
        }

        @Override
        public ActionMode startActionMode(ActionMode.Callback callback) {
            if (!isTextInputTarget()) {
                return null;
            }
            return super.startActionMode(callback);
        }

        @Override
        public ActionMode startActionMode(ActionMode.Callback callback, int type) {
            if (!isTextInputTarget()) {
                return null;
            }
            return super.startActionMode(callback, type);
        }
    }

    private static class AndroidHostBridge {
        private final Context context;

        AndroidHostBridge(Context context) {
            this.context = context.getApplicationContext();
        }

        @JavascriptInterface
        public void saveState(String json) {
            try {
                SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                prefs.edit().putString(KEY_SAVE, json).apply();
            } catch (Throwable ignored) {
            }
        }

        @JavascriptInterface
        public String loadState() {
            try {
                SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                return prefs.getString(KEY_SAVE, "");
            } catch (Throwable ignored) {
                return "";
            }
        }

        @JavascriptInterface
        public void clearState() {
            try {
                SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                prefs.edit().remove(KEY_SAVE).apply();
            } catch (Throwable ignored) {
            }
        }

        @JavascriptInterface
        public void haptic(String kind) {
            try {
                Vibrator vib = null;
                if (Build.VERSION.SDK_INT >= 31) {
                    VibratorManager vm = (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                    if (vm != null) {
                        vib = vm.getDefaultVibrator();
                    }
                } else {
                    @SuppressWarnings("deprecation")
                    Vibrator legacy = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
                    vib = legacy;
                }
                if (vib == null || !vib.hasVibrator()) {
                    return;
                }
                if (Build.VERSION.SDK_INT >= 26) {
                    if ("success".equals(kind)) {
                        vib.vibrate(VibrationEffect.createWaveform(new long[]{0, 16, 30, 22}, -1));
                    } else {
                        vib.vibrate(VibrationEffect.createOneShot(12, VibrationEffect.DEFAULT_AMPLITUDE));
                    }
                } else {
                    @SuppressWarnings("deprecation")
                    long ms = "success".equals(kind) ? 30L : 12L;
                    vib.vibrate(ms);
                }
            } catch (Throwable ignored) {
            }
        }
    }
}
