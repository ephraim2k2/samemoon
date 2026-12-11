package app.samemoon.connect;

import android.content.Context;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    if (getBridge() != null && getBridge().getWebView() != null) {
      getBridge().getWebView().addJavascriptInterface(new AudioBridge(), "SameMoonAudio");
    }
  }

  private class AudioBridge {
    @JavascriptInterface
    public void setSpeaker(boolean on) {
      runOnUiThread(() -> {
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (am == null) return;
        am.setMode(AudioManager.MODE_IN_COMMUNICATION);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
          int targetType = on
            ? AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
            : AudioDeviceInfo.TYPE_BUILTIN_EARPIECE;
          for (AudioDeviceInfo dev : am.getAvailableCommunicationDevices()) {
            if (dev.getType() == targetType) {
              am.setCommunicationDevice(dev);
              break;
            }
          }
        }
        am.setSpeakerphoneOn(on);
      });
    }

    @JavascriptInterface
    public void resetAudio() {
      runOnUiThread(() -> {
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (am == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
          am.clearCommunicationDevice();
        }
        am.setSpeakerphoneOn(false);
        am.setMode(AudioManager.MODE_NORMAL);
      });
    }
  }
}
