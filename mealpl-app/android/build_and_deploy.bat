@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo ========================================
echo    MealPl APK Build + Deploy to Yandex
echo ========================================

set JAVA_HOME=C:\jdk21
set PATH=C:\jdk21\bin;%PATH%

cd /d C:\sites\pishikod\mealpl\mealpl-app\android

echo [1/3] Building APK...
C:\jdk21\bin\java -Dorg.gradle.appname=gradlew -classpath gradle\wrapper\gradle-wrapper.jar org.gradle.wrapper.GradleWrapperMain assembleDebug --no-daemon
if %ERRORLEVEL% neq 0 (
    echo BUILD FAILED! Error code: %ERRORLEVEL%
    pause
    exit /b %ERRORLEVEL%
)

echo [2/3] Build successful, looking for APK...

set APK_SRC=
for /r %%f in (app\build\outputs\apk\debug\*.apk) do set "APK_SRC=%%f"
if not defined APK_SRC (
    echo ERROR: APK file not found in build output!
    pause
    exit /b 1
)

echo Found APK: %APK_SRC%

set YANDEX_TARGET=H:\YandexDisk\[4] ПРОЕКТЫ\mealpl
set FILENAME=mealpl-app.apk

:: Copy to local APK folder
if exist "!APK_SRC!" (
    echo Copying to C:\sites\pishikod\mealpl\APK\...
    copy /Y "!APK_SRC!" "C:\sites\pishikod\mealpl\APK\!FILENAME!" >nul
)


if exist "!YANDEX_TARGET!" (
    echo [3/3] Deploying to YandexDisk...
    
    :: Remove ALL old APK files in target
    echo Cleaning old APKs...
    for %%a in ("!YANDEX_TARGET!\*.apk") do (
        echo   Deleting: %%a
        del "%%a" >nul 2>&1
    )
    
    :: Copy new APK
    copy "!APK_SRC!" "!YANDEX_TARGET!\!FILENAME!" >nul
    if exist "!YANDEX_TARGET!\!FILENAME!" (
        echo SUCCESS: Deployed to YandexDisk!
        echo   !YANDEX_TARGET!\!FILENAME!
        
        :: Show file size
        for %%f in ("!YANDEX_TARGET!\!FILENAME!") do (
            set FILESIZE=%%~zf
            set /a FILESIZE_KB=!FILESIZE! / 1024
            echo   Size: !FILESIZE_KB! KB
        )
    ) else (
        echo WARNING: Copy failed - check path
    )
) else (
    echo WARNING: YandexDisk path not found: !YANDEX_TARGET!
    echo APK built but not deployed.
)

echo ========================================
echo    Done!
echo ========================================
pause