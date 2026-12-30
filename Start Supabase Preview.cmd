@echo off
setlocal
cd /d "%~dp0"
title Dripzy - Supabase testing
node scripts/staging.mjs
if errorlevel 1 pause
