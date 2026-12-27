package in.liveipo.app;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.annotation.Keep;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "LiveIpoNativeShare";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        attachNativeShareBridge();
    }

    private void attachNativeShareBridge() {
        try {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                WebView webView = this.bridge.getWebView();
                webView.addJavascriptInterface(new NativeShareBridge(), "LiveIpoNativeShare");
            }
        } catch (Exception e) {
            Log.e(TAG, "Failed to attach LiveIpoNativeShare bridge", e);
        }
    }

    @Keep
    public class NativeShareBridge {

        @JavascriptInterface
        public boolean shareImageBase64(String base64Data, String fileName, String title, String text) {
            if (base64Data == null || base64Data.trim().isEmpty()) {
                return false;
            }
            try {
                String cleanB64 = base64Data.trim();
                int commaIdx = cleanB64.indexOf(',');
                if (cleanB64.startsWith("data:") && commaIdx >= 0) {
                    cleanB64 = cleanB64.substring(commaIdx + 1);
                }

                byte[] imageBytes = Base64.decode(cleanB64, Base64.DEFAULT);
                if (imageBytes == null || imageBytes.length == 0) {
                    return false;
                }

                File shareDir = new File(getCacheDir(), "shared_posters");
                if (!shareDir.exists() && !shareDir.mkdirs()) {
                    Log.e(TAG, "Failed to create shared_posters cache directory");
                    return false;
                }

                long now = System.currentTimeMillis();
                File[] existing = shareDir.listFiles();
                if (existing != null) {
                    for (File f : existing) {
                        if (now - f.lastModified() > 3600_000L) {
                            //noinspection ResultOfMethodCallIgnored
                            f.delete();
                        }
                    }
                }

                String safeName = (fileName == null || fileName.trim().isEmpty())
                        ? "LiveIPO_Poster.png"
                        : fileName.trim().replaceAll("[^a-zA-Z0-9._-]", "_");
                if (!safeName.toLowerCase().endsWith(".png")) {
                    safeName = safeName + ".png";
                }

                File outFile = new File(shareDir, safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(imageBytes);
                    fos.flush();
                }

                final Uri contentUri = FileProvider.getUriForFile(
                        MainActivity.this,
                        getPackageName() + ".fileprovider",
                        outFile
                );
                final String shareTitle = (title == null || title.trim().isEmpty()) ? "Live IPO" : title.trim();
                final String shareBody = (text == null) ? "" : text;

                runOnUiThread(() -> {
                    try {
                        Intent sendIntent = new Intent(Intent.ACTION_SEND);
                        sendIntent.setType("image/png");
                        sendIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                        sendIntent.putExtra(Intent.EXTRA_TITLE, shareTitle);
                        sendIntent.putExtra(Intent.EXTRA_SUBJECT, shareTitle);
                        if (!shareBody.isEmpty()) {
                            sendIntent.putExtra(Intent.EXTRA_TEXT, shareBody);
                        }
                        sendIntent.setClipData(ClipData.newRawUri(shareTitle, contentUri));
                        sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                        Intent chooser = Intent.createChooser(sendIntent, "Share IPO Poster");
                        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(chooser);
                    } catch (Exception uiErr) {
                        Log.e(TAG, "Failed to launch Android share chooser", uiErr);
                    }
                });
                return true;
            } catch (Exception e) {
                Log.e(TAG, "shareImageBase64 failed", e);
                return false;
            }
        }
    }
}
