@echo off
chcp 65001 >nul
setlocal
echo ======================================
echo   FULL REBUILD: clean + build + APK
echo ======================================

echo [0/3] Cleaning old APKs...
del /q "C:\sites\pishikod\mealpl\APK\mealpl-app.apk" 2>nul
del /q "C:\sites\pishikod\mealpl\mealpl-app\android\app\build\outputs\apk\debug\*.apk" 2>nul
echo Cleaned.

echo [1/3] npm build...
cd /d C:\sites\pishikod\mealpl\mealpl-app
call npm run build
if %ERRORLEVEL% neq 0 (
    echo npm build FAILED!
    pause
    exit /b 1
)

echo [2/3] npx cap sync...
call npx cap sync android
if %ERRORLEVEL% neq 0 (
    echo cap sync FAILED!
    pause
    exit /b 1
)

echo [3/3] Gradle assembleDebug...
cd /d C:\sites\pishikod\mealpl\mealpl-app\android
set JAVA_HOME=C:\jdk21
set PATH=C:\jdk21\bin;%PATH%
C:\jdk21\bin\java -Dorg.gradle.appname=gradlew -classpath gradle\wrapper\gradle-wrapper.jar org.gradle.wrapper.GradleWrapperMain assembleDebug --no-daemon
if %ERRORLEVEL% neq 0 (
    echo Gradle build FAILED!
    pause
    exit /b 1
)

echo Copying APK...
for /r %%f in (app\build\outputs\apk\debug\*.apk) do copy "%%f" "C:\sites\pishikod\mealpl\APK\mealpl-app.apk"

echo ======================================
echo   DONE
echo ======================================
pause