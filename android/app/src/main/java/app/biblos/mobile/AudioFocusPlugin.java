package app.biblos.mobile;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Foco de áudio da voz da IA (preferência « Jouer avec les autres sons »).
 * O WebView não gere o foco de áudio de forma fiável, por isso a app pede-o
 * aqui explicitamente:
 * - {@code request}: pede o foco transitório (padrão de voz / mensagem
 *   falada): a música de outra app pausa (ou baixa) enquanto a IA fala e
 *   volta sozinha a seguir;
 * - {@code abandon}: devolve o foco (pausa longa, fim, parar, ou mistura
 *   ligada);
 * - evento {@code focusChange} ({@code state}: loss / lossTransient / duck /
 *   gain): outra app (chamada, música) tomou ou devolveu o foco — a página
 *   pausa e retoma a leitura.
 */
@CapacitorPlugin(name = "AudioFocus")
public class AudioFocusPlugin extends Plugin {

  private AudioManager manager;
  private AudioFocusRequest request;
  private boolean held = false;

  private final AudioManager.OnAudioFocusChangeListener listener =
      change -> {
        String state;
        switch (change) {
          case AudioManager.AUDIOFOCUS_LOSS:
            state = "loss";
            held = false;
            break;
          case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT:
            state = "lossTransient";
            break;
          case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK:
            state = "duck";
            break;
          case AudioManager.AUDIOFOCUS_GAIN:
            state = "gain";
            break;
          default:
            return;
        }
        JSObject data = new JSObject();
        data.put("state", state);
        notifyListeners("focusChange", data);
      };

  private AudioManager manager() {
    if (manager == null) {
      manager = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    }
    return manager;
  }

  @PluginMethod
  public void request(PluginCall call) {
    AudioManager audio = manager();
    if (audio == null) {
      call.reject("no-audio-manager");
      return;
    }
    int result;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      if (request == null) {
        AudioAttributes attributes =
            new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
        request =
            new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                .setAudioAttributes(attributes)
                .setOnAudioFocusChangeListener(listener)
                .setWillPauseWhenDucked(false)
                .build();
      }
      result = audio.requestAudioFocus(request);
    } else {
      result =
          audio.requestAudioFocus(
              listener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT);
    }
    held = result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    JSObject out = new JSObject();
    out.put("granted", held);
    call.resolve(out);
  }

  @PluginMethod
  public void abandon(PluginCall call) {
    release();
    call.resolve();
  }

  private void release() {
    AudioManager audio = manager();
    if (audio == null) return;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      if (request != null) audio.abandonAudioFocusRequest(request);
    } else {
      audio.abandonAudioFocus(listener);
    }
    held = false;
  }

  @Override
  protected void handleOnDestroy() {
    if (held) release();
  }
}
