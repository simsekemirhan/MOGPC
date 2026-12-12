@echo off
rem MogHelper.exe'yi .NET Framework 4 csc.exe ile derler (her Windows'ta bulunur; SDK gerekmez).
setlocal
set CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
if not exist "%CSC%" (
  echo csc.exe bulunamadi: %CSC%
  exit /b 1
)
if not exist native-build mkdir native-build
"%CSC%" /nologo /optimize+ /target:exe /platform:x64 /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /out:native-build\MogHelper.exe native\MogHelper.cs
exit /b %ERRORLEVEL%
