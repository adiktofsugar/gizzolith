@echo off
rem What `./scripts/setup` runs on Windows. It does the same as the shell script next to it.
setlocal
cd /d "%~dp0.."
if not exist node_modules\minimist call npx pnpm@10 install || exit /b 1
node scripts\setup.ts %*
