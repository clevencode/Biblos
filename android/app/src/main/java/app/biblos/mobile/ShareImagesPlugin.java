package app.biblos.mobile;

import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Telas do texto em estatuto: partilhar uma ou várias imagens PNG.
 * - {@code put}: guarda a imagem {@code index} em cache/share (nomes fixos:
 *   cada partilha escreve por cima da anterior, nada se acumula).
 * - {@code share}: folha de partilha do sistema com as {@code count} primeiras
 *   (FileProvider, leitura temporária só para a app escolhida).
 */
@CapacitorPlugin(name = "ShareImages")
public class ShareImagesPlugin extends Plugin {

  /** Igual a STATUS_SCREENS_MAX (src/shareStatusScreens.ts). */
  private static final int MAX_IMAGES = 10;
  private static final int MAX_BYTES = 20 * 1024 * 1024;

  private final ExecutorService executor = Executors.newSingleThreadExecutor();

  @PluginMethod
  public void put(PluginCall call) {
    int index = call.getInt("index", -1);
    String data = call.getString("data");
    if (index < 0 || index >= MAX_IMAGES || data == null || data.isEmpty()) {
      call.reject("imagem inválida");
      return;
    }
    executor.execute(() -> {
      try {
        byte[] bytes = Base64.decode(data, Base64.DEFAULT);
        if (bytes.length == 0 || bytes.length > MAX_BYTES) {
          call.reject("tamanho inválido");
          return;
        }
        try (FileOutputStream out = new FileOutputStream(imageFile(index))) {
          out.write(bytes);
        }
        call.resolve();
      } catch (Exception e) {
        call.reject("falha ao gravar: " + e.getMessage(), e);
      }
    });
  }

  @PluginMethod
  public void share(PluginCall call) {
    int count = call.getInt("count", 0);
    String title = call.getString("title", "Biblos");
    if (count < 1 || count > MAX_IMAGES) {
      call.reject("número de imagens inválido");
      return;
    }
    try {
      ArrayList<Uri> uris = new ArrayList<>();
      String authority = getContext().getPackageName() + ".fileprovider";
      for (int i = 0; i < count; i++) {
        File file = imageFile(i);
        if (!file.isFile()) {
          call.reject("imagem não encontrada");
          return;
        }
        uris.add(FileProvider.getUriForFile(getContext(), authority, file));
      }
      Intent send = new Intent(count > 1 ? Intent.ACTION_SEND_MULTIPLE : Intent.ACTION_SEND);
      send.setType("image/png");
      if (count > 1) send.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
      else send.putExtra(Intent.EXTRA_STREAM, uris.get(0));
      send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      Intent chooser = Intent.createChooser(send, title);
      chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      getActivity().startActivity(chooser);
      call.resolve();
    } catch (Exception e) {
      call.reject("falha ao partilhar: " + e.getMessage(), e);
    }
  }

  private File imageFile(int index) {
    File dir = new File(getContext().getCacheDir(), "share");
    if (!dir.isDirectory()) dir.mkdirs();
    return new File(dir, "biblos-statut-" + (index + 1) + ".png");
  }
}
