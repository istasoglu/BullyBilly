package com.istasoglu.bullybilly;
import android.app.Activity;
import android.os.*;
import android.view.*;
import android.webkit.*;
import java.io.IOException;

public class Billy extends Activity {
 // The app opens the live game, so it always matches the website. Without a connection
 // it falls back to the copy of the game packed inside the app.
 static final String LIVE="https://bullybilly.vercel.app/";
 static final String BASE="https://appassets.androidplatform.net/";
 WebView web;
 Vibrator vibrator;
 public void onCreate(Bundle state){
  super.onCreate(state);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  vibrator=(Vibrator)getSystemService(VIBRATOR_SERVICE);
  web=new WebView(this);
  web.setBackgroundColor(0xffe8e8e3);
  setContentView(web);
  WebSettings s=web.getSettings();
  s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
  s.setMediaPlaybackRequiresUserGesture(false);
  s.setAllowFileAccess(false);s.setAllowContentAccess(false);
  web.addJavascriptInterface(this,"BillyAndroid");
  web.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){String u=r.getUrl().toString();return !(u.startsWith(BASE)||u.startsWith(LIVE));}
   public void onReceivedError(WebView w,WebResourceRequest r,WebResourceError e){
    if(r.isForMainFrame()&&r.getUrl().toString().startsWith(LIVE))w.loadUrl(BASE+"index.html");
   }
   public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
    String url=r.getUrl().toString();
    if(url.startsWith(LIVE))return null;
    if(!url.startsWith(BASE))return new WebResourceResponse("text/plain","UTF-8",404,"Blocked",null,null);
    String name=r.getUrl().getPath().substring(1);
    if(name.isEmpty())name="index.html";
    String type=name.endsWith(".html")?"text/html":name.endsWith(".js")?"text/javascript":name.endsWith(".wav")?"audio/wav":name.endsWith(".png")?"image/png":name.endsWith(".ttf")?"font/ttf":name.endsWith(".webmanifest")?"application/manifest+json":name.endsWith(".css")?"text/css":name.endsWith(".svg")?"image/svg+xml":name.endsWith(".webp")?"image/webp":name.endsWith(".json")?"application/json":"text/plain";
    try{return new WebResourceResponse(type,"UTF-8",getAssets().open("web/"+name));}
    catch(IOException e){return new WebResourceResponse("text/plain","UTF-8",404,"Missing",null,null);}
   }
  });
  web.loadUrl(LIVE);
 }
 @JavascriptInterface public void vibrate(long ms,int amp){
  if(vibrator==null||!vibrator.hasVibrator())return;
  if(Build.VERSION.SDK_INT>=26&&vibrator.hasAmplitudeControl())vibrator.vibrate(VibrationEffect.createOneShot(ms,amp));
  else vibrator.vibrate(VibrationEffect.createOneShot(ms,VibrationEffect.DEFAULT_AMPLITUDE));
 }
 protected void onResume(){super.onResume();web.onResume();
  if(Build.VERSION.SDK_INT>=30){getWindow().setDecorFitsSystemWindows(false);WindowInsetsController c=getWindow().getInsetsController();if(c!=null){c.hide(WindowInsets.Type.systemBars());c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);}}}
 protected void onPause(){web.onPause();super.onPause();}
}
