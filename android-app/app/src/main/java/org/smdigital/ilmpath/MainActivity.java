package org.smdigital.ilmpath;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * IlmPath Android app: a WebView wrapper around the live site, with a
 * force-update check against GitHub Releases.
 *
 * On every launch the app asks GitHub for the latest release of
 * techtagbd/ilmpath. If that release's tag (vX.Y.Z) is newer than this
 * app's version, a non-dismissable update screen is shown and the site
 * does not load until the user downloads and installs the new APK.
 * If the check itself fails (e.g. no internet), the site loads normally.
 */
public class MainActivity extends Activity {

    private static final String SITE_URL = "https://ilmpath.smdigital.dpdns.org";
    private static final String SITE_HOST = "ilmpath.smdigital.dpdns.org";
    private static final String LATEST_RELEASE_API =
            "https://api.github.com/repos/techtagbd/ilmpath/releases/latest";
    private static final String RELEASES_PAGE =
            "https://github.com/techtagbd/ilmpath/releases/latest";

    private WebView webView;
    private ProgressBar progressBar;
    private boolean updateBlocked = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);

        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        FrameLayout.LayoutParams progressParams = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, 8);
        progressParams.gravity = Gravity.TOP;
        root.addView(progressBar, progressParams);

        setContentView(root);
        setupWebView();

        // Check for a forced update first; load the site only if up to date
        // (or if the check cannot be completed).
        checkForUpdate();
    }

    private void setupWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setUserAgentString(settings.getUserAgentString() + " IlmPathApp/1.0.0");

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost();
                if (host != null && (host.equals(SITE_HOST) || host.endsWith(".smdigital.dpdns.org"))) {
                    return false; // stay inside the app
                }
                // Telegram, Facebook, YouTube, payment pages etc. open in their own app/browser.
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                    return false;
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progressBar.setProgress(newProgress);
                progressBar.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }
        });
    }

    private void checkForUpdate() {
        final String currentVersion = currentVersionName();
        new Thread(() -> {
            String latestTag = null;
            String apkUrl = null;
            try {
                HttpURLConnection conn = (HttpURLConnection) new URL(LATEST_RELEASE_API).openConnection();
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setRequestProperty("Accept", "application/vnd.github+json");
                conn.setRequestProperty("User-Agent", "IlmPathApp/" + currentVersion);
                if (conn.getResponseCode() == 200) {
                    StringBuilder body = new StringBuilder();
                    try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                            conn.getInputStream(), StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = reader.readLine()) != null) body.append(line);
                    }
                    JSONObject release = new JSONObject(body.toString());
                    latestTag = release.optString("tag_name", "");
                    JSONArray assets = release.optJSONArray("assets");
                    if (assets != null) {
                        for (int i = 0; i < assets.length(); i++) {
                            JSONObject asset = assets.getJSONObject(i);
                            if (asset.optString("name", "").toLowerCase().endsWith(".apk")) {
                                apkUrl = asset.optString("browser_download_url", null);
                                break;
                            }
                        }
                    }
                }
                conn.disconnect();
            } catch (Exception ignored) {
                // Offline or GitHub unreachable: do not block the app.
            }

            final String tag = latestTag;
            final String downloadUrl = apkUrl;
            runOnUiThread(() -> {
                if (tag != null && isNewerVersion(tag, currentVersion)) {
                    showForceUpdateScreen(tag, currentVersion, downloadUrl);
                } else {
                    loadSite();
                }
            });
        }).start();
    }

    private void loadSite() {
        if (!updateBlocked && webView.getUrl() == null) {
            webView.loadUrl(SITE_URL);
        }
    }

    private void showForceUpdateScreen(String latestTag, String currentVersion, String apkUrl) {
        updateBlocked = true;

        TextView message = new TextView(this);
        message.setText("IlmPath-এর নতুন আপডেট এসেছে (" + latestTag + ")।\n\n"
                + "আপনার অ্যাপের version: v" + currentVersion + "\n\n"
                + "আপডেট না নিলে অ্যাপ খুলবে না। নিচের বাটনে চাপ দিয়ে নতুন APK ডাউনলোড করে ইনস্টল করুন।");
        message.setTextSize(17);
        message.setTextColor(Color.parseColor("#0b3d91"));
        message.setPadding(56, 40, 56, 8);

        new AlertDialog.Builder(this)
                .setTitle("🔄 নতুন আপডেট এসেছে")
                .setView(message)
                .setCancelable(false)
                .setPositiveButton("⬇️ আপডেট ডাউনলোড করুন", (dialog, which) -> {
                    String target = (apkUrl != null && !apkUrl.isEmpty()) ? apkUrl : RELEASES_PAGE;
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(target)));
                    } catch (Exception ignored) {
                    }
                    // Keep blocking: re-show the screen when the user returns
                    // without updating. Installing the new APK replaces this app.
                    webView.postDelayed(() ->
                            showForceUpdateScreen(latestTag, currentVersion, apkUrl), 1500);
                })
                .setNegativeButton("বন্ধ করুন", (dialog, which) -> finish())
                .show();
    }

    private String currentVersionName() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "1.0.0";
        }
    }

    /** Compares "v1.2.3" style tags against the installed version name. */
    static boolean isNewerVersion(String latestTag, String currentVersion) {
        int[] latest = parseVersion(latestTag);
        int[] current = parseVersion(currentVersion);
        if (latest == null || current == null) return false;
        for (int i = 0; i < 3; i++) {
            if (latest[i] != current[i]) return latest[i] > current[i];
        }
        return false;
    }

    private static int[] parseVersion(String version) {
        if (version == null) return null;
        String v = version.trim();
        if (v.startsWith("v") || v.startsWith("V")) v = v.substring(1);
        String[] parts = v.split("[.\\-+]");
        if (parts.length == 0) return null;
        int[] result = new int[3];
        try {
            for (int i = 0; i < Math.min(3, parts.length); i++) {
                result[i] = Integer.parseInt(parts[i].replaceAll("[^0-9]", ""));
            }
        } catch (NumberFormatException e) {
            return null;
        }
        return result;
    }

    @Override
    public void onBackPressed() {
        if (!updateBlocked && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }
}
