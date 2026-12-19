$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
$b="$env:ANDROID_HOME/build-tools/36.0.0"
$jar="$env:ANDROID_HOME/platforms/android-36/android.jar"
$j="$env:JAVA_HOME/bin"
$o="outputs/android"
$sign="$env:USERPROFILE/.signing/BullyBilly"
Remove-Item -Recurse -Force $o -ErrorAction Ignore
New-Item -Force -ItemType Directory "$o/classes","$o/dex","$o/assets/web/voice",$sign | Out-Null
foreach($f in 'index.html','app.js','motion.js','sound.js','game.js','icon.png','icon-192.png','apple-touch-icon.png','favicon-32.png','Anton-Regular.ttf','manifest.webmanifest'){Copy-Item $f "$o/assets/web/$f"}
Copy-Item voice/* "$o/assets/web/voice/"
& "$b/aapt2.exe" compile --dir android/res -o "$o/res.zip"
& "$b/aapt2.exe" link -I $jar --manifest android/AndroidManifest.xml -o "$o/base.apk" "$o/res.zip"
# Add the game files with jar, which writes forward slashes. aapt2 -A on Windows wrote
# "assets/web\app.js", which Android cannot find, so the app showed nothing.
& "$j/jar.exe" uf "$o/base.apk" -C "$o" assets
& "$j/javac.exe" -encoding UTF-8 -source 8 -target 8 -Xlint:-options -classpath $jar -d "$o/classes" android/Billy.java
& "$j/jar.exe" cf "$o/code.jar" -C "$o/classes" .
& "$j/java.exe" -cp "$b/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib $jar --output "$o/dex" "$o/code.jar"
& "$j/jar.exe" uf "$o/base.apk" -C "$o/dex" classes.dex
& "$b/zipalign.exe" -f 4 "$o/base.apk" "$o/aligned.apk"
if(!(Test-Path "$sign/pass")){
 $secret=ConvertTo-SecureString ([Convert]::ToBase64String([Guid]::NewGuid().ToByteArray()+[Guid]::NewGuid().ToByteArray())) -AsPlainText -Force
 ConvertFrom-SecureString $secret | Set-Content "$sign/pass"
}
try{
 $env:BILLY_SIGN=[Net.NetworkCredential]::new("",(ConvertTo-SecureString (Get-Content "$sign/pass"))).Password
 if(!(Test-Path "$sign/billy.p12")){
  & "$j/keytool.exe" -genkeypair -keystore "$sign/billy.p12" -storetype PKCS12 -alias billy -keyalg RSA -keysize 3072 -validity 12000 -dname "CN=Bully Billy" -storepass:env BILLY_SIGN
 }
 & "$j/java.exe" -jar "$b/lib/apksigner.jar" sign --ks "$sign/billy.p12" --ks-pass env:BILLY_SIGN --out "outputs/BullyBilly.apk" "$o/aligned.apk"
 & "$j/java.exe" -jar "$b/lib/apksigner.jar" verify "outputs/BullyBilly.apk"
}finally{Remove-Item Env:BILLY_SIGN -ErrorAction Ignore}
