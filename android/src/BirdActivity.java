package io.github.poteha2015glitch.birdgame;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.regex.Pattern;

public final class BirdActivity extends Activity {
    // A stable HTTPS origin keeps saves in private DOM storage across signed updates.
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ENTRY = "https://" + HOST + "/index.html";
    private static final Pattern ASSET = Pattern.compile(
        "/(index[.]html|game[.]js|style[.]css|art/[a-zA-Z0-9-]+[.]webp|fonts/[a-zA-Z0-9-]+[.]woff2)");
    private static final Pattern RELEASE = Pattern.compile(
        "https://github[.]com/poteha2015-glitch/Bird-game/releases/download/v[0-9]+[.][0-9]+[.][0-9]+/Bird-Game[.]apk");
    private WebView game;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        game = new WebView(this);
        game.setBackgroundColor(Color.rgb(22, 138, 221));
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        game.setOverScrollMode(View.OVER_SCROLL_NEVER);
        game.setWebViewClient(new GameClient());
        setContentView(game);
        game.loadUrl(ENTRY);
    }

    private static WebResourceResponse error() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
            Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private final class GameClient extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (!"https".equals(url.getScheme())) return error();
            if (!HOST.equals(url.getAuthority())) {
                // A failed update lookup does not prevent offline play.
                if ("https://api.github.com/repos/poteha2015-glitch/Bird-game/releases/latest".equals(url.toString()))
                    return null;
                return error();
            }
            String path = url.getEncodedPath();
            if (path == null || !ASSET.matcher(path).matches()) return error();
            String mime = path.endsWith(".html") ? "text/html" :
                          path.endsWith(".css") ? "text/css" :
                          path.endsWith(".js") ? "application/javascript" :
                          path.endsWith(".woff2") ? "font/woff2" : "image/webp";
            try {
                InputStream bytes = getAssets().open(path.substring(1));
                String charset = mime.startsWith("text/") || path.endsWith(".js") ? "UTF-8" : null;
                return new WebResourceResponse(mime, charset, 200, "OK",
                    Collections.singletonMap("Cache-Control", "no-store"), bytes);
            } catch (IOException e) {
                return error();
            }
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            String url = request.getUrl().toString();
            if (ENTRY.equals(url)) return false;
            if (request.isForMainFrame() && request.hasGesture() && RELEASE.matcher(url).matches()) {
                try {
                    // Android's browser and package installer retain control of the download and install.
                    startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()).addCategory(Intent.CATEGORY_BROWSABLE));
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(BirdActivity.this, "Не удалось открыть браузер", Toast.LENGTH_LONG).show();
                }
            }
            return true;
        }
    }

    @SuppressWarnings("deprecation")
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && game != null) {
            game.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN |
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        }
    }

    @Override public void onBackPressed() {
        game.evaluateJavascript("window.birdBack ? window.birdBack() : false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) {
                if (!"true".equals(handled) && !isFinishing()) finish();
            }
        });
    }

    @Override protected void onPause() {
        game.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        game.onResume();
    }

    @Override protected void onDestroy() {
        if (game.getParent() instanceof ViewGroup) ((ViewGroup) game.getParent()).removeView(game);
        game.destroy();
        super.onDestroy();
    }
}
