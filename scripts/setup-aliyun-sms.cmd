@echo off
cd /d "%~dp0.."
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/setup-aliyun-sms.mjs
pause
