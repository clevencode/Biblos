package app.biblos.mobile;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Barras do sistema (estado + navegação) « transparentes »: sempre visíveis,
 * com a cor de fundo da app e ícones do tema — também na tela cheia do leitor.
 *
 * - Android 15+ (edge-to-edge obrigatório): as barras já são transparentes e a
 *   WebView desenha por trás; a cor da janela cobre a área de insets quando o
 *   Capacitor a reserva (WebView antiga).
 * - Android ≤ 14: a cor das barras = fundo da app, sem véu de contraste — o
 *   resultado visual é o mesmo (barra fundida com o leitor).
 */
@CapacitorPlugin(name = "SystemBarsColor")
public class SystemBarsColorPlugin extends Plugin {

  @PluginMethod
  public void apply(PluginCall call) {
    String hex = call.getString("color");
    boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
    Activity activity = getActivity();
    if (activity == null || hex == null) {
      call.reject("Cor ou Activity indisponível");
      return;
    }
    final int color;
    try {
      color = Color.parseColor(hex);
    } catch (IllegalArgumentException e) {
      call.reject("Cor inválida: " + hex);
      return;
    }
    activity.runOnUiThread(() -> {
      try {
        applyColors(activity.getWindow(), color, dark);
        call.resolve();
      } catch (Exception e) {
        call.reject("Barras do sistema falharam", e);
      }
    });
  }

  @SuppressWarnings("deprecation")
  private static void applyColors(Window window, int color, boolean dark) {
    /* Área de insets reservada (se houver) com o fundo da app. */
    window.setBackgroundDrawable(new ColorDrawable(color));
    /* Sem efeito no Android 15+ (já transparentes); ≤ 14: fundem-se com a app. */
    window.setStatusBarColor(color);
    window.setNavigationBarColor(color);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      /* Sem véu translúcido do sistema por cima da barra de navegação. */
      window.setStatusBarContrastEnforced(false);
      window.setNavigationBarContrastEnforced(false);
    }
    WindowInsetsControllerCompat controller =
      WindowCompat.getInsetsController(window, window.getDecorView());
    controller.setAppearanceLightStatusBars(!dark);
    controller.setAppearanceLightNavigationBars(!dark);
  }
}
