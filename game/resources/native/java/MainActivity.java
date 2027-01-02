package __PKG__;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

/**
 * Точка входа приложения. Регистрируем свой плагин обновлений,
 * чтобы игра могла скачать и поставить новый APK прямо из WebView.
 */
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GryazUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
