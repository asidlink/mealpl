@echo off
chcp 65001 >nul
set JAVA_HOME=C:\jdk21
set PATH=C:\jdk21\bin;%PATH%
cd /d C:\sites\pishikod\mealpl\mealpl-app\android
echo Building APK...
C:\jdk21\bin\java -Dorg.gradle.appname=gradlew -classpath gradle\wrapper\gradle-wrapper.jar org.gradle.wrapper.GradleWrapperMain assembleDebug --no-daemon
if %ERRORLEVEL% neq 0 (
    echo BUILD FAILED!
    pause
    exit /b %ERRORLEVEL%
)
echo Copying APK...
for /r %%f in (app\build\outputs\apk\debug\*.apk) do copy "%%f" "C:\sites\pishikod\mealpl\APK\mealpl-app.apk"
echo Done!
pause
