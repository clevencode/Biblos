package app.biblos.mobile;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.Comparator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Ficheiros gerados pela IA — áudio (mp3) e vídeo-letra (mp4 / webm):
 * « Télécharger » e « Partager ».
 * - {@code save}: grava em Téléchargements/Biblos (Android 10+, MediaStore,
 *   sem permissões); antes do Android 10, na pasta de música / filmes da
 *   própria app (também sem permissões). Guarda sempre uma cópia em
 *   cache/media para partilhar (no máximo {@link #CACHE_KEEP} ficheiros).
 * - {@code share}: folha de partilha do sistema com a cópia em cache
 *   (FileProvider, leitura temporária só para a app escolhida).
 * O tipo vem da extensão do nome (só .mp3 / .mp4 / .webm).
 */
@CapacitorPlugin(name = "MediaFile")
public class MediaFilePlugin extends Plugin {

  private static final String FOLDER = "Biblos";
  private static final int CACHE_KEEP = 8;
  /** Vídeo da resposta inteira (~5 min ≈ 37 MB); teto com folga para as longas. */
  private static final int MAX_BYTES = 120 * 1024 * 1024;

  private final ExecutorService executor = Executors.newSingleThreadExecutor();

  @PluginMethod
  public void save(PluginCall call) {
    String name = safeName(call.getString("name"));
    String data = call.getString("data");
    if (name == null || data == null || data.isEmpty()) {
      call.reject("ficheiro inválido");
      return;
    }
    executor.execute(() -> {
      try {
        byte[] bytes = Base64.decode(data, Base64.DEFAULT);
        if (bytes.length == 0 || bytes.length > MAX_BYTES) {
          call.reject("tamanho inválido");
          return;
        }
        writeFile(new File(cacheDir(), name), bytes);
        trimCache();
        String location = saveVisible(name, bytes);
        JSObject result = new JSObject();
        result.put("location", location);
        call.resolve(result);
      } catch (Exception e) {
        call.reject("falha ao gravar: " + e.getMessage(), e);
      }
    });
  }

  @PluginMethod
  public void share(PluginCall call) {
    String name = safeName(call.getString("name"));
    String title = call.getString("title", "Biblos");
    File file = name == null ? null : new File(cacheDir(), name);
    if (file == null || !file.isFile()) {
      call.reject("ficheiro não encontrado");
      return;
    }
    try {
      Uri uri = FileProvider.getUriForFile(
        getContext(),
        getContext().getPackageName() + ".fileprovider",
        file
      );
      Intent send = new Intent(Intent.ACTION_SEND);
      send.setType(mime(name));
      send.putExtra(Intent.EXTRA_STREAM, uri);
      send.putExtra(Intent.EXTRA_TITLE, title);
      send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      Intent chooser = Intent.createChooser(send, title);
      chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      getActivity().startActivity(chooser);
      call.resolve();
    } catch (Exception e) {
      call.reject("falha ao partilhar: " + e.getMessage(), e);
    }
  }

  /** Só o nome (sem pastas), caracteres seguros, terminado em .mp3 / .mp4 / .webm. */
  static String safeName(String raw) {
    if (raw == null) return null;
    String name = raw.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]+", " ").trim();
    if (name.isEmpty() || name.startsWith(".")) return null;
    if (name.length() > 120) name = name.substring(0, 120).trim();
    String lower = name.toLowerCase();
    if (lower.endsWith(".mp3") || lower.endsWith(".mp4") || lower.endsWith(".webm")) return name;
    return name + ".mp3";
  }

  static String mime(String name) {
    String lower = name.toLowerCase();
    if (lower.endsWith(".mp4")) return "video/mp4";
    if (lower.endsWith(".webm")) return "video/webm";
    return "audio/mpeg";
  }

  private File cacheDir() {
    File dir = new File(getContext().getCacheDir(), "media");
    if (!dir.isDirectory()) dir.mkdirs();
    return dir;
  }

  private void trimCache() {
    File[] files = cacheDir().listFiles();
    if (files == null || files.length <= CACHE_KEEP) return;
    Arrays.sort(files, Comparator.comparingLong(File::lastModified).reversed());
    for (int i = CACHE_KEEP; i < files.length; i++) {
      //noinspection ResultOfMethodCallIgnored
      files[i].delete();
    }
  }

  private static void writeFile(File file, byte[] bytes) throws Exception {
    try (FileOutputStream out = new FileOutputStream(file)) {
      out.write(bytes);
    }
  }

  /** Cópia visível ao utilizador; devolve onde ficou (texto curto). */
  private String saveVisible(String name, byte[] bytes) throws Exception {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ContentResolver resolver = getContext().getContentResolver();
      ContentValues values = new ContentValues();
      values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
      values.put(MediaStore.MediaColumns.MIME_TYPE, mime(name));
      values.put(
        MediaStore.MediaColumns.RELATIVE_PATH,
        Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER
      );
      values.put(MediaStore.MediaColumns.IS_PENDING, 1);
      Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
      if (uri == null) throw new IllegalStateException("MediaStore indisponível");
      try (OutputStream out = resolver.openOutputStream(uri)) {
        if (out == null) throw new IllegalStateException("sem escrita");
        out.write(bytes);
      } catch (Exception e) {
        resolver.delete(uri, null, null);
        throw e;
      }
      values.clear();
      values.put(MediaStore.MediaColumns.IS_PENDING, 0);
      resolver.update(uri, values, null, null);
      return Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER;
    }
    File dir =
      getContext()
        .getExternalFilesDir(
          mime(name).startsWith("video/") ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_MUSIC
        );
    if (dir == null) return null;
    if (!dir.isDirectory()) dir.mkdirs();
    writeFile(new File(dir, name), bytes);
    return dir.getAbsolutePath();
  }
}
