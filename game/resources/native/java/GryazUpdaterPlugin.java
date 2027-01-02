package __PKG__;

import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import android.util.Log;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Обновление «прямо из игры»:
 *  1) качаем APK из релиза GitHub во внешнюю папку приложения;
 *  2) отдаём файл системному установщику через FileProvider.
 *
 * Плагин зовётся из JS как Capacitor.Plugins.GryazUpdater.install({ url })
 * и присылает событие "progress" с полем progress (0..1).
 */
@CapacitorPlugin(name = "GryazUpdater")
public class GryazUpdaterPlugin extends Plugin {
    private static final String TAG = "GryazUpdater";
    private static final String SUB_DIR = "updates";
    private static final String FILE_NAME = "gryaz-arena-update.apk";
    private static final int TIMEOUT_CONNECT = 20000;
    private static final int TIMEOUT_READ = 60000;

    @PluginMethod
    public void install(final PluginCall call) {
        final String url = call.getString("url");
        if (url == null || url.trim().isEmpty()) {
            call.reject("Пустой адрес обновления");
            return;
        }

        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    File dir = new File(getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), SUB_DIR);
                    if (!dir.exists() && !dir.mkdirs()) {
                        throw new Exception("не удалось создать папку для загрузки");
                    }
                    File target = new File(dir, FILE_NAME);
                    if (target.exists()) {
                        // старый файл может быть занят установщиком — не считаем это фатальным
                        if (!target.delete()) Log.w(TAG, "не удалось удалить старый APK");
                    }

                    download(url.trim(), target);
                    installApk(target);

                    JSObject result = new JSObject();
                    result.put("file", target.getAbsolutePath());
                    call.resolve(result);
                } catch (Exception e) {
                    Log.e(TAG, "обновление не удалось", e);
                    call.reject("Не удалось обновить: " + e.getMessage());
                }
            }
        }).start();
    }

    private void installApk(File apk) {
        Uri uri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                apk
        );
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
    }

    private void download(String address, File target) throws Exception {
        HttpURLConnection conn = null;
        InputStream in = null;
        OutputStream out = null;
        try {
            conn = open(address);
            // GitHub отдаёт 302 на objects.githubusercontent.com — идём по редиректам вручную
            int redirects = 0;
            while (isRedirect(conn.getResponseCode()) && redirects < 8) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null) throw new Exception("пустой редирект от GitHub");
                conn = open(location);
                redirects += 1;
            }

            int code = conn.getResponseCode();
            if (code != HttpURLConnection.HTTP_OK) {
                throw new Exception("сервер ответил HTTP " + code);
            }

            long total = conn.getContentLength();
            in = conn.getInputStream();
            out = new FileOutputStream(target);

            byte[] buffer = new byte[64 * 1024];
            long done = 0;
            int read;
            int lastPercent = -1;
            while ((read = in.read(buffer)) > 0) {
                out.write(buffer, 0, read);
                done += read;
                if (total > 0) {
                    int percent = (int) Math.min(100, (done * 100) / total);
                    if (percent != lastPercent) {
                        lastPercent = percent;
                        JSObject progress = new JSObject();
                        progress.put("progress", percent / 100.0);
                        progress.put("bytes", done);
                        notifyListeners("progress", progress);
                    }
                }
            }
            out.flush();

            if (target.length() < 1024) {
                throw new Exception("файл обновления слишком маленький");
            }
        } finally {
            try {
                if (out != null) out.close();
            } catch (Exception ignored) {
                // закрываем молча
            }
            try {
                if (in != null) in.close();
            } catch (Exception ignored) {
                // закрываем молча
            }
            if (conn != null) conn.disconnect();
        }
    }

    private HttpURLConnection open(String address) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(address).openConnection();
        conn.setConnectTimeout(TIMEOUT_CONNECT);
        conn.setReadTimeout(TIMEOUT_READ);
        conn.setInstanceFollowRedirects(false);
        conn.setRequestProperty("User-Agent", "GryazArena-Updater");
        conn.setRequestProperty("Accept", "application/octet-stream");
        return conn;
    }

    private boolean isRedirect(int code) {
        return code == 301 || code == 302 || code == 303 || code == 307 || code == 308;
    }
}
