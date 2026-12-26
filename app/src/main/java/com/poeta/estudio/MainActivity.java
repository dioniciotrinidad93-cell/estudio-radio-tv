package com.poeta.estudio;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.audiofx.BassBoost;
import android.media.audiofx.Equalizer;
import android.media.audiofx.LoudnessEnhancer;
import android.os.Environment;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import java.util.ArrayList;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Pantalla única: una WebView con la app (assets/web) y un puente "Android"
 * para lo que la página no puede hacer sola: red sin restricciones, grabar,
 * compartir, voz del sistema y mantener el audio vivo en segundo plano.
 */
public class MainActivity extends Activity {

    private static final String UA = "EstudioRadioTV/1.0 (Android)";

    private WebView web;
    private FrameLayout raiz;
    private View vistaCompleta;
    private WebChromeClient.CustomViewCallback cbCompleta;
    private TextToSpeech tts;
    private boolean ttsListo = false;
    private final ExecutorService pool = Executors.newFixedThreadPool(6);
    private final ExecutorService grabador = Executors.newSingleThreadExecutor();
    private volatile boolean grabando = false;
    private volatile boolean detenerGrabacion = false;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        raiz = new FrameLayout(this);
        web = new WebView(this);
        raiz.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(raiz);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setAllowFileAccess(true);
        s.setTextZoom(100);

        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new Chrome());
        web.addJavascriptInterface(new Puente(), "Android");

        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                ttsListo = true;
                tts.setLanguage(new Locale("es"));
            }
        });

        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        }

        web.loadUrl("file:///android_asset/web/index.html");
    }

    @Override
    public void onBackPressed() {
        if (vistaCompleta != null) {
            salirPantallaCompleta();
            return;
        }
        web.evaluateJavascript("(window.atras ? window.atras() : false)", valor -> {
            if (!"true".equals(valor)) {
                moveTaskToBack(true);
            }
        });
    }

    @Override
    protected void onDestroy() {
        stopService(new Intent(this, KeepAliveService.class));
        detenerGrabacion = true;
        detenerAudio();
        if (tts != null) {
            tts.shutdown();
        }
        pool.shutdownNow();
        web.destroy();
        super.onDestroy();
    }

    private void salirPantallaCompleta() {
        if (vistaCompleta == null) {
            return;
        }
        raiz.removeView(vistaCompleta);
        vistaCompleta = null;
        web.setVisibility(View.VISIBLE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        if (cbCompleta != null) {
            cbCompleta.onCustomViewHidden();
            cbCompleta = null;
        }
    }

    /** Video en pantalla completa. */
    private class Chrome extends WebChromeClient {
        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            if (vistaCompleta != null) {
                callback.onCustomViewHidden();
                return;
            }
            vistaCompleta = view;
            cbCompleta = callback;
            raiz.addView(view, new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
            web.setVisibility(View.GONE);
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }

        @Override
        public void onHideCustomView() {
            salirPantallaCompleta();
        }
    }

    // ---------- ayudas de red ----------

    private HttpURLConnection abrir(String direccion, int esperaMs, boolean icy) throws IOException {
        String u = direccion;
        for (int i = 0; i < 6; i++) {
            HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(esperaMs);
            c.setInstanceFollowRedirects(false);
            c.setRequestProperty("User-Agent", UA);
            if (icy) {
                c.setRequestProperty("Icy-MetaData", "1");
            }
            int codigo = c.getResponseCode();
            if (codigo >= 300 && codigo < 400) {
                String destino = c.getHeaderField("Location");
                c.disconnect();
                if (destino == null) {
                    throw new IOException("Redirección sin destino");
                }
                u = new URL(new URL(u), destino).toString();
                continue;
            }
            return c;
        }
        throw new IOException("Demasiadas redirecciones");
    }

    private String descargarTexto(String direccion, int esperaMs) throws IOException {
        HttpURLConnection c = abrir(direccion, esperaMs, false);
        try {
            int codigo = c.getResponseCode();
            if (codigo < 200 || codigo >= 300) {
                throw new IOException("El servidor respondió " + codigo);
            }
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
                char[] buf = new char[8192];
                int n;
                while ((n = r.read(buf)) != -1) {
                    sb.append(buf, 0, n);
                }
            }
            return sb.toString();
        } finally {
            c.disconnect();
        }
    }

    private boolean probarCanal(String direccion) {
        HttpURLConnection c = null;
        try {
            c = abrir(direccion, 6000, false);
            int codigo = c.getResponseCode();
            if (codigo < 200 || codigo >= 300) {
                return false;
            }
            try (InputStream in = c.getInputStream()) {
                byte[] b = new byte[512];
                return in.read(b) > 0;
            }
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) {
                c.disconnect();
            }
        }
    }

    private String leerTituloIcy(String direccion) throws IOException {
        HttpURLConnection c = abrir(direccion, 15000, true);
        try {
            String mi = c.getHeaderField("icy-metaint");
            if (mi == null) {
                return "";
            }
            int metaint = Integer.parseInt(mi.trim());
            if (metaint <= 0) {
                return "";
            }
            InputStream in = c.getInputStream();
            byte[] buf = new byte[4096];
            int resto = metaint;
            while (resto > 0) {
                int n = in.read(buf, 0, Math.min(buf.length, resto));
                if (n == -1) {
                    return "";
                }
                resto -= n;
            }
            int largo = in.read() * 16;
            if (largo <= 0) {
                return "";
            }
            byte[] mb = new byte[largo];
            int leido = 0;
            while (leido < largo) {
                int n = in.read(mb, leido, largo - leido);
                if (n == -1) {
                    break;
                }
                leido += n;
            }
            String meta = new String(mb, 0, leido, "UTF-8");
            int a = meta.indexOf("StreamTitle='");
            if (a < 0) {
                return "";
            }
            a += "StreamTitle='".length();
            int z = meta.indexOf("';", a);
            if (z < 0) {
                z = meta.indexOf('\'', a);
            }
            if (z < 0) {
                return "";
            }
            return meta.substring(a, z).trim();
        } finally {
            c.disconnect();
        }
    }

    private void responder(String id, boolean ok, String carga) {
        final String js = "window.__nativo(" + JSONObject.quote(id) + "," + ok + "," + JSONObject.quote(carga) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    private boolean hayInternet() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            Network red = cm.getActiveNetwork();
            if (red == null) {
                return false;
            }
            NetworkCapabilities caps = cm.getNetworkCapabilities(red);
            return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Exception e) {
            return true;
        }
    }


    // ---------- buscar por voz ----------

    private static final int COD_VOZ = 4711;

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent datos) {
        super.onActivityResult(pedido, resultado, datos);
        if (pedido != COD_VOZ) {
            return;
        }
        String texto = "";
        if (resultado == RESULT_OK && datos != null) {
            ArrayList<String> r = datos.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (r != null && !r.isEmpty()) {
                texto = r.get(0);
            }
        }
        web.evaluateJavascript("window.__voz && window.__voz(" + JSONObject.quote(texto) + ")", null);
    }

    // ---------- audio nativo con ecualizador ----------

    private MediaPlayer mp;
    private boolean mpListo = false;
    private Equalizer eq;
    private LoudnessEnhancer le;
    private BassBoost bb;
    private boolean efOn = false;
    private int[] efNiveles = new int[0];
    private int efLoud = 0;
    private int efBass = 0;
    private long descargaId = -1;

    private void evento(String tipo, String dato) {
        final String js = "window.__audioEvento && window.__audioEvento(" + JSONObject.quote(tipo) + "," + JSONObject.quote(dato) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    private void liberarEfectos() {
        try { if (eq != null) { eq.release(); } } catch (Exception e) { /* nada */ }
        try { if (le != null) { le.release(); } } catch (Exception e) { /* nada */ }
        try { if (bb != null) { bb.release(); } } catch (Exception e) { /* nada */ }
        eq = null;
        le = null;
        bb = null;
    }

    private void aplicarEfectos() {
        liberarEfectos();
        if (!efOn || mp == null || !mpListo) {
            return;
        }
        int sesion;
        try {
            sesion = mp.getAudioSessionId();
        } catch (Exception e) {
            return;
        }
        try {
            eq = new Equalizer(0, sesion);
            int bandas = eq.getNumberOfBands();
            for (int b = 0; b < bandas && b < efNiveles.length; b++) {
                eq.setBandLevel((short) b, (short) efNiveles[b]);
            }
            eq.setEnabled(true);
        } catch (Exception e) {
            eq = null;
        }
        try {
            if (efLoud > 0) {
                le = new LoudnessEnhancer(sesion);
                le.setTargetGain(efLoud);
                le.setEnabled(true);
            }
        } catch (Exception e) {
            le = null;
        }
        try {
            if (efBass > 0) {
                bb = new BassBoost(0, sesion);
                if (bb.getStrengthSupported()) {
                    bb.setStrength((short) efBass);
                    bb.setEnabled(true);
                }
            }
        } catch (Exception e) {
            bb = null;
        }
    }

    private void detenerAudio() {
        liberarEfectos();
        if (mp != null) {
            MediaPlayer p = mp;
            mp = null;
            mpListo = false;
            try {
                p.setOnPreparedListener(null);
                p.setOnErrorListener(null);
                p.setOnCompletionListener(null);
                p.setOnInfoListener(null);
                p.stop();
            } catch (Exception e) {
                // nada
            }
            try {
                p.release();
            } catch (Exception e) {
                // nada
            }
        }
        mpListo = false;
    }

    // ---------- puente con la página ----------

    private class Puente {

        @JavascriptInterface
        public void voice() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-MX");
                    i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Di el nombre de la radio");
                    startActivityForResult(i, COD_VOZ);
                } catch (Exception e) {
                    web.evaluateJavascript("window.__voz && window.__voz('')", null);
                }
            });
        }

        @JavascriptInterface
        public void speakStop() {
            runOnUiThread(() -> {
                if (ttsListo) {
                    tts.stop();
                }
            });
        }

        @JavascriptInterface
        public void audioPlay(final String url, final int posMs) {
            runOnUiThread(() -> {
                detenerAudio();
                final MediaPlayer p = new MediaPlayer();
                mp = p;
                try {
                    p.setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
                    Map<String, String> cabeceras = new HashMap<>();
                    cabeceras.put("User-Agent", UA);
                    p.setDataSource(MainActivity.this, Uri.parse(url), cabeceras);
                    p.setOnPreparedListener(m -> {
                        if (mp != m) {
                            return;
                        }
                        mpListo = true;
                        try {
                            if (posMs > 0) {
                                m.seekTo(posMs);
                            }
                            m.start();
                        } catch (Exception e) {
                            evento("error", String.valueOf(e.getMessage()));
                            return;
                        }
                        aplicarEfectos();
                        evento("listo", "");
                    });
                    p.setOnErrorListener((m, what, extra) -> {
                        if (mp == m) {
                            evento("error", what + "/" + extra);
                        }
                        return true;
                    });
                    p.setOnCompletionListener(m -> {
                        if (mp == m) {
                            evento("fin", "");
                        }
                    });
                    p.setOnInfoListener((m, what, extra) -> {
                        if (mp == m) {
                            if (what == MediaPlayer.MEDIA_INFO_BUFFERING_START) {
                                evento("buffer", "");
                            } else if (what == MediaPlayer.MEDIA_INFO_BUFFERING_END) {
                                evento("continua", "");
                            }
                        }
                        return false;
                    });
                    p.prepareAsync();
                } catch (Exception e) {
                    evento("error", String.valueOf(e.getMessage()));
                }
            });
        }

        @JavascriptInterface
        public void audioPause() {
            runOnUiThread(() -> {
                try {
                    if (mp != null && mpListo) {
                        mp.pause();
                    }
                } catch (Exception e) {
                    // nada
                }
            });
        }

        @JavascriptInterface
        public void audioResume() {
            runOnUiThread(() -> {
                try {
                    if (mp != null && mpListo) {
                        mp.start();
                    }
                } catch (Exception e) {
                    // nada
                }
            });
        }

        @JavascriptInterface
        public void audioStop() {
            runOnUiThread(MainActivity.this::detenerAudio);
        }

        @JavascriptInterface
        public void audioSeek(final int ms) {
            runOnUiThread(() -> {
                try {
                    if (mp != null && mpListo) {
                        mp.seekTo(ms);
                    }
                } catch (Exception e) {
                    // nada
                }
            });
        }

        @JavascriptInterface
        public int audioPos() {
            try {
                return (mp != null && mpListo) ? mp.getCurrentPosition() : 0;
            } catch (Exception e) {
                return 0;
            }
        }

        @JavascriptInterface
        public int audioDur() {
            try {
                return (mp != null && mpListo) ? Math.max(0, mp.getDuration()) : 0;
            } catch (Exception e) {
                return 0;
            }
        }

        @JavascriptInterface
        public void audioRate(final float velocidad) {
            runOnUiThread(() -> {
                try {
                    if (mp != null && mpListo && mp.isPlaying()) {
                        mp.setPlaybackParams(mp.getPlaybackParams().setSpeed(velocidad));
                    }
                } catch (Exception e) {
                    // nada
                }
            });
        }

        @JavascriptInterface
        public void audioVolume(final float volumen) {
            runOnUiThread(() -> {
                try {
                    if (mp != null) {
                        mp.setVolume(volumen, volumen);
                    }
                } catch (Exception e) {
                    // nada
                }
            });
        }

        @JavascriptInterface
        public String eqInfo() {
            MediaPlayer temporal = null;
            Equalizer prueba = null;
            try {
                temporal = new MediaPlayer();
                prueba = new Equalizer(0, temporal.getAudioSessionId());
                JSONArray bandas = new JSONArray();
                for (int b = 0; b < prueba.getNumberOfBands(); b++) {
                    bandas.put(prueba.getCenterFreq((short) b) / 1000);
                }
                short[] rango = prueba.getBandLevelRange();
                JSONObject o = new JSONObject();
                o.put("ok", true);
                o.put("bandas", bandas);
                o.put("min", (int) rango[0]);
                o.put("max", (int) rango[1]);
                return o.toString();
            } catch (Exception ex) {
                return "{\"ok\":false}";
            } finally {
                try {
                    if (prueba != null) {
                        prueba.release();
                    }
                } catch (Exception ex2) {
                    // nada
                }
                try {
                    if (temporal != null) {
                        temporal.release();
                    }
                } catch (Exception ex3) {
                    // nada
                }
            }
        }

        @JavascriptInterface
        public void eqConfig(final String json) {
            try {
                JSONObject o = new JSONObject(json);
                efOn = o.optBoolean("on", false);
                JSONArray n = o.optJSONArray("niveles");
                int[] niveles = new int[n == null ? 0 : n.length()];
                for (int i = 0; i < niveles.length; i++) {
                    niveles[i] = n.optInt(i, 0);
                }
                efNiveles = niveles;
                efLoud = o.optInt("loud", 0);
                efBass = o.optInt("bass", 0);
            } catch (Exception e) {
                return;
            }
            runOnUiThread(() -> aplicarEfectos());
        }

        @JavascriptInterface
        public String appVersion() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void descargarApk(final String url) {
            runOnUiThread(() -> {
                try {
                    if (!getPackageManager().canRequestPackageInstalls()) {
                        Intent permiso = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + getPackageName()));
                        startActivity(permiso);
                        return;
                    }
                    final DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
                    r.setTitle("Estudio Radio y TV");
                    r.setDescription("Descargando la actualización");
                    r.setMimeType("application/vnd.android.package-archive");
                    r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    r.setDestinationInExternalFilesDir(MainActivity.this, Environment.DIRECTORY_DOWNLOADS, "Estudio-Radio-TV.apk");
                    descargaId = dm.enqueue(r);
                    BroadcastReceiver receptor = new BroadcastReceiver() {
                        @Override
                        public void onReceive(Context c, Intent in) {
                            long id = in.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                            if (id != descargaId) {
                                return;
                            }
                            try {
                                unregisterReceiver(this);
                            } catch (Exception e) {
                                // nada
                            }
                            Uri apk = dm.getUriForDownloadedFile(id);
                            if (apk == null) {
                                return;
                            }
                            Intent instalar = new Intent(Intent.ACTION_VIEW);
                            instalar.setDataAndType(apk, "application/vnd.android.package-archive");
                            instalar.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(instalar);
                        }
                    };
                    IntentFilter filtro = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
                    if (Build.VERSION.SDK_INT >= 33) {
                        registerReceiver(receptor, filtro, Context.RECEIVER_EXPORTED);
                    } else {
                        registerReceiver(receptor, filtro);
                    }
                } catch (Exception e) {
                    // nada
                }
            });
        }

        @JavascriptInterface
        public boolean hasInternet() {
            return hayInternet();
        }

        @JavascriptInterface
        public void httpGet(final String id, final String url, final int ms) {
            pool.execute(() -> {
                try {
                    responder(id, true, descargarTexto(url, ms));
                } catch (Exception e) {
                    responder(id, false, String.valueOf(e.getMessage()));
                }
            });
        }

        @JavascriptInterface
        public void probe(final String id, final String url) {
            pool.execute(() -> responder(id, true, probarCanal(url) ? "1" : "0"));
        }

        @JavascriptInterface
        public void icyTitle(final String id, final String url) {
            pool.execute(() -> {
                try {
                    responder(id, true, leerTituloIcy(url));
                } catch (Exception e) {
                    responder(id, false, String.valueOf(e.getMessage()));
                }
            });
        }

        @JavascriptInterface
        public void speak(final String texto) {
            runOnUiThread(() -> {
                if (ttsListo) {
                    tts.speak(texto, TextToSpeech.QUEUE_FLUSH, null, "estudio");
                }
            });
        }

        @JavascriptInterface
        public void share(final String texto) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TEXT, texto);
                startActivity(Intent.createChooser(i, "Compartir"));
            });
        }

        @JavascriptInterface
        public void copy(final String texto) {
            runOnUiThread(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                cm.setPrimaryClip(ClipData.newPlainText("canal", texto));
            });
        }

        @JavascriptInterface
        public void openExternal(final String url, final String mime) {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    if (mime == null || mime.isEmpty()) {
                        i.setData(Uri.parse(url));
                    } else {
                        i.setDataAndType(Uri.parse(url), mime);
                    }
                    startActivity(i);
                } catch (Exception e) {
                    // no hay aplicación para abrirlo
                }
            });
        }

        @JavascriptInterface
        public void keepAwake(final boolean activar, final String titulo) {
            runOnUiThread(() -> {
                Intent i = new Intent(MainActivity.this, KeepAliveService.class);
                if (activar) {
                    i.putExtra("titulo", titulo);
                    startForegroundService(i);
                } else {
                    stopService(i);
                }
            });
        }

        @JavascriptInterface
        public void keepScreenOn(final boolean activar) {
            runOnUiThread(() -> {
                if (activar) {
                    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        @JavascriptInterface
        public void vibrate(final int ms) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v != null && v.hasVibrator()) {
                    v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                }
            } catch (Exception e) {
                // sin vibrador
            }
        }

        @JavascriptInterface
        public void startRecording(final String id, final String url, final String nombre) {
            if (grabando) {
                responder(id, false, "Ya estás grabando");
                return;
            }
            grabando = true;
            detenerGrabacion = false;
            grabador.execute(() -> {
                Uri uri = null;
                long total = 0;
                String error = null;
                try {
                    HttpURLConnection c = abrir(url, 30000, false);
                    int codigo = c.getResponseCode();
                    if (codigo < 200 || codigo >= 300) {
                        throw new IOException("El servidor respondió " + codigo);
                    }
                    String tipo = c.getContentType();
                    String mime = "audio/mpeg";
                    String ext = ".mp3";
                    if (tipo != null) {
                        String t = tipo.toLowerCase(Locale.ROOT);
                        if (t.contains("mpegurl")) {
                            throw new IOException("Esta emisora usa un formato que no se puede grabar");
                        } else if (t.startsWith("video")) {
                            throw new IOException("La televisión no se puede grabar en esta versión");
                        } else if (t.contains("aac")) {
                            mime = "audio/aac";
                            ext = ".aac";
                        } else if (t.contains("ogg")) {
                            mime = "audio/ogg";
                            ext = ".ogg";
                        }
                    }
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, nombre + ext);
                    cv.put(MediaStore.Downloads.MIME_TYPE, mime);
                    cv.put(MediaStore.Downloads.RELATIVE_PATH, "Download/EstudioRadioTV");
                    cv.put(MediaStore.Downloads.IS_PENDING, 1);
                    uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) {
                        throw new IOException("No se pudo crear el archivo");
                    }
                    try (InputStream in = c.getInputStream();
                         OutputStream out = getContentResolver().openOutputStream(uri)) {
                        byte[] buf = new byte[8192];
                        int n;
                        while (!detenerGrabacion && (n = in.read(buf)) != -1 && total < 600L * 1024 * 1024) {
                            out.write(buf, 0, n);
                            total += n;
                        }
                    }
                    c.disconnect();
                    ContentValues listo = new ContentValues();
                    listo.put(MediaStore.Downloads.IS_PENDING, 0);
                    getContentResolver().update(uri, listo, null, null);
                } catch (Exception e) {
                    error = String.valueOf(e.getMessage());
                }
                grabando = false;
                if (error == null && total > 0) {
                    responder(id, true, String.valueOf(total));
                } else {
                    if (uri != null) {
                        try {
                            getContentResolver().delete(uri, null, null);
                        } catch (Exception e) {
                            // nada
                        }
                    }
                    responder(id, false, error != null ? error : "No llegó audio");
                }
            });
        }

        @JavascriptInterface
        public void stopRecording() {
            detenerGrabacion = true;
        }

        @JavascriptInterface
        public String listRecordings() {
            JSONArray lista = new JSONArray();
            String[] proyeccion = {
                    MediaStore.Downloads._ID, MediaStore.Downloads.DISPLAY_NAME,
                    MediaStore.Downloads.SIZE, MediaStore.Downloads.MIME_TYPE
            };
            try (Cursor cur = getContentResolver().query(
                    MediaStore.Downloads.EXTERNAL_CONTENT_URI, proyeccion,
                    MediaStore.Downloads.RELATIVE_PATH + " LIKE ?", new String[]{"Download/EstudioRadioTV%"},
                    MediaStore.Downloads.DATE_ADDED + " DESC")) {
                while (cur != null && cur.moveToNext()) {
                    JSONObject o = new JSONObject();
                    long idArchivo = cur.getLong(0);
                    o.put("uri", ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, idArchivo).toString());
                    o.put("nombre", cur.getString(1));
                    o.put("tam", cur.getLong(2));
                    o.put("mime", cur.getString(3));
                    lista.put(o);
                }
            } catch (Exception e) {
                // lista vacía
            }
            return lista.toString();
        }

        @JavascriptInterface
        public void openFile(final String uri, final String mime) {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(Uri.parse(uri), mime);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(i);
                } catch (Exception e) {
                    // no hay reproductor
                }
            });
        }

        @JavascriptInterface
        public void shareFile(final String uri, final String mime) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_STREAM, Uri.parse(uri));
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(i, "Compartir grabación"));
            });
        }

        @JavascriptInterface
        public boolean deleteFile(final String uri) {
            try {
                return getContentResolver().delete(Uri.parse(uri), null, null) > 0;
            } catch (Exception e) {
                return false;
            }
        }
    }
}
