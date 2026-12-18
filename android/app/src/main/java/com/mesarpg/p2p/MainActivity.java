package com.mesarpg.p2p;

import android.Manifest;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.Arrays;

public class MainActivity extends BridgeActivity {

    private static final int REQ_RECORD_AUDIO = 4201;
    private PermissionRequest pendingAudioPermissionRequest = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);

            // Estende BridgeWebChromeClient para preservar <input type="file"> e diálogos do Capacitor
            webView.setWebChromeClient(new MesaWebChromeClient(this.bridge));
        }

        // Solicita permissão de microfone antecipadamente para agilizar o Canal de Voz P2P
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, new String[]{ Manifest.permission.RECORD_AUDIO }, REQ_RECORD_AUDIO);
        }
    }

    private boolean isAppOrigin(Uri origin) {
        if (origin == null) return false;
        String scheme = origin.getScheme();
        String host = origin.getHost();
        return "https".equalsIgnoreCase(scheme) && "localhost".equalsIgnoreCase(host);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_RECORD_AUDIO && pendingAudioPermissionRequest != null) {
            PermissionRequest req = pendingAudioPermissionRequest;
            pendingAudioPermissionRequest = null;
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            runOnUiThread(() -> {
                if (granted) {
                    req.grant(req.getResources());
                } else {
                    req.deny();
                }
            });
        }
    }

    private class MesaWebChromeClient extends BridgeWebChromeClient {

        MesaWebChromeClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            if (request == null) return;
            String[] resources = request.getResources();
            boolean asksAudio = resources != null && Arrays.asList(resources).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE);
            boolean asksVideo = resources != null && Arrays.asList(resources).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE);

            if (asksAudio && !asksVideo) {
                boolean trusted = isAppOrigin(request.getOrigin()) || (bridge != null && bridge.isTrustedOrigin(request.getOrigin()));
                if (!trusted) {
                    request.deny();
                    return;
                }
                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    runOnUiThread(() -> request.grant(resources));
                } else {
                    if (pendingAudioPermissionRequest != null) {
                        pendingAudioPermissionRequest.deny();
                    }
                    pendingAudioPermissionRequest = request;
                    ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[]{ Manifest.permission.RECORD_AUDIO },
                        REQ_RECORD_AUDIO
                    );
                }
                return;
            }

            super.onPermissionRequest(request);
        }
    }
}
