package com.hiftiron.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;
import java.util.regex.Pattern;

public class MainActivity extends BridgeActivity {
    private static final String ALLOWED_HOST = "ironprogram-brown.vercel.app";
    private static final Pattern SAFE_URI_PART_PATTERN = Pattern.compile("^[A-Za-z0-9._~+=&%-]{1,4096}$");

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Bloqueo nativo de capturas de pantalla y grabación de pantalla en el móvil (FLAG_SECURE)
        getWindow().setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        );
        handleSafeDeepLink(getIntent());
    }

    @Override
    public void onResume() {
        super.onResume();
        getWindow().setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        );
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleSafeDeepLink(intent);
    }

    private void handleSafeDeepLink(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) {
            return;
        }
        Uri uri = intent.getData();
        if (uri == null || this.bridge == null || this.bridge.getWebView() == null) {
            return;
        }

        // Consumir inmediatamente la URI del Intent para evitar re-ejecución en rotación o arranque
        intent.setData(null);
        setIntent(intent);

        if (
            !"https".equalsIgnoreCase(uri.getScheme()) ||
            !ALLOWED_HOST.equalsIgnoreCase(uri.getHost()) ||
            uri.getPort() != -1 ||
            uri.getUserInfo() != null
        ) {
            return;
        }

        String rawPath = uri.getPath();
        final String safePath;
        if ("/competidores".equals(rawPath) || (rawPath != null && rawPath.startsWith("/competidores/"))) {
            safePath = "/competidores";
        } else if ("/gimnasio".equals(rawPath) || (rawPath != null && rawPath.startsWith("/gimnasio/"))) {
            safePath = "/gimnasio";
        } else {
            return;
        }

        String rawQuery = uri.getEncodedQuery();
        if (rawQuery != null && !rawQuery.isEmpty() && !SAFE_URI_PART_PATTERN.matcher(rawQuery).matches()) {
            return;
        }

        String rawFragment = uri.getEncodedFragment();
        if (rawFragment != null && !rawFragment.isEmpty() && !SAFE_URI_PART_PATTERN.matcher(rawFragment).matches()) {
            return;
        }

        String rawLocalUrl = this.bridge.getLocalUrl();
        if (rawLocalUrl == null || rawLocalUrl.isEmpty()) {
            return;
        }

        String baseLocalUrl = rawLocalUrl.replaceAll("/+$", "");
        String reloadParam = "_dl=" + SystemClock.elapsedRealtime();
        String finalQuery = (rawQuery != null && !rawQuery.isEmpty())
            ? (rawQuery + "&" + reloadParam)
            : reloadParam;

        StringBuilder targetBuilder = new StringBuilder(baseLocalUrl)
            .append(safePath)
            .append("?")
            .append(finalQuery);

        if (rawFragment != null && !rawFragment.isEmpty()) {
            targetBuilder.append("#").append(rawFragment);
        }

        final String targetUrl = targetBuilder.toString();
        this.bridge.getWebView().post(() -> {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                this.bridge.getWebView().loadUrl(targetUrl);
            }
        });
    }
}
