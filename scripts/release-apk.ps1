param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("staff", "owner")]
  [string]$Flavor,

  [Parameter(Mandatory = $true)]
  [string]$Version,

  [Parameter(Mandatory = $true)]
  [int]$Build,

  [Parameter(Mandatory = $true)]
  [string]$Notes,

  [switch]$Publish
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$expectedSha256 = "2b71cb859f4ed57301921d752707aa6b4235a48efad39f8807dacecf625741b9"
$expectedPkg = "in.dripzy.workforce.$Flavor"
$dartFile = Join-Path $root "mobile\lib\$Flavor.dart"
$buildConst = if ($Flavor -eq "staff") { "kStaffBuild" } else { "kOwnerBuild" }
$apkName = if ($Flavor -eq "staff") { "Dripzy-Staff-$Version.apk" } else { "Dripzy-Owner-$Version.apk" }
$productFile = if ($Flavor -eq "staff") { "Dripzy-Staff-Release.apk" } else { "Dripzy-Owner-Release.apk" }
$productApk = Join-Path $root "deliverables\products\$productFile"

# 1. Verify Dart build constant matches -Build (prevents endless update popup loop)
$dartText = Get-Content $dartFile -Raw
if ($dartText -notmatch "$buildConst\s*=\s*$Build\s*;") {
  throw "Mismatch: $buildConst in $dartFile must equal $Build before building."
}

# 2. Verify -Build strictly exceeds current live version (prevents downgrade / silent skip)
$verJsonPath = Join-Path $root "public\app-version.json"
$localMeta = Get-Content $verJsonPath -Raw | ConvertFrom-Json
$localBuild = [int]$localMeta.$Flavor.build
if ($Build -le $localBuild) {
  throw "Build $Build must be greater than current $Flavor build $localBuild in public/app-version.json."
}
try {
  $cb = Get-Random
  $liveMeta = Invoke-RestMethod -Uri "https://dripzy-workforce.dripzy-attendance.workers.dev/app-version.json?cb=$cb" -TimeoutSec 8
  $liveBuild = [int]$liveMeta.$Flavor.build
  if ($Build -le $liveBuild) {
    throw "Build $Build must be greater than live $Flavor build $liveBuild."
  }
} catch {
  if ($_.Exception.Message -match "must be greater than live") { throw }
  Write-Warning "Could not check live app-version.json (continuing against local check): $($_.Exception.Message)"
}

# 3. Load permanent production keystore (never prints password!)
$keystore = Join-Path $root ".local\signing\dripzy-release.jks"
$passFile = Join-Path $root ".local\signing\keystore.pass"
if (-not (Test-Path $keystore) -or -not (Test-Path $passFile)) {
  throw "Missing permanent release keystore or password file in .local\signing\"
}
$pass = (Get-Content $passFile -Raw).Trim()
$env:ANDROID_HOME = Join-Path $root ".tools\sdk"
$env:ANDROID_SDK_ROOT = Join-Path $root ".tools\sdk"
$env:DRIPZY_KEYSTORE = (Resolve-Path $keystore).Path
$env:DRIPZY_KEY_ALIAS = "dripzy-release"
$env:DRIPZY_STORE_PASSWORD = $pass
$env:DRIPZY_KEY_PASSWORD = $pass

# 4. Build release APK
$flutter = Join-Path $root ".tools\flutter\bin\flutter.bat"
$target = "lib/$Flavor.dart"
$defines = if ($Flavor -eq "staff") {
  @("--dart-define=GATEWAY_URL=https://192.168.1.3:8443", "--dart-define=STAFF_WIFI=DRIPZY")
} else {
  @("--dart-define=ADMIN_URL=https://dripzy-workforce.dripzy-attendance.workers.dev")
}

try {
  Push-Location (Join-Path $root "mobile")
  & $flutter build apk --release --flavor $Flavor --target $target --target-platform android-arm64 --build-name $Version --build-number $Build @defines --android-project-arg=kotlin.incremental=false
  if ($LASTEXITCODE -ne 0) { throw "Flutter build failed ($LASTEXITCODE)" }
} finally {
  Pop-Location
  Remove-Item Env:DRIPZY_STORE_PASSWORD, Env:DRIPZY_KEY_PASSWORD -ErrorAction SilentlyContinue
}

# 5. Strictly verify signing cert SHA-256 and package metadata (prevents 'App not installed')
$builtApk = Join-Path $root "mobile\build\app\outputs\flutter-apk\app-$Flavor-release.apk"
$bt = Join-Path $root ".tools\sdk\build-tools\36.0.0"
$certOut = (& "$bt\apksigner.bat" verify --print-certs $builtApk) -join "`n"
if ($certOut -notmatch "SHA-256 digest:\s*$expectedSha256") {
  throw "ABORTED: APK cert SHA-256 does NOT match permanent DRIPZY release keystore!"
}
$badging = (& "$bt\aapt2.exe" dump badging $builtApk) -join "`n"
if ($badging -notmatch "name='$expectedPkg' versionCode='$Build' versionName='$Version'") {
  throw "ABORTED: APK package/version mismatch! Expected $expectedPkg / $Build / $Version."
}

Copy-Item $builtApk $productApk -Force
$size = (Get-Item $productApk).Length
Write-Host "VERIFIED: $productApk ($size bytes, $expectedPkg v$Version+$Build, cert OK)" -ForegroundColor Green

if (-not $Publish) {
  Write-Host "Build complete. Re-run with -Publish to upload to R2 and push in-app update." -ForegroundColor Cyan
  exit 0
}

# 6. Upload APK to R2 first (never announce update before file exists!)
Push-Location $root
npx wrangler r2 object put "dripzy-releases/$apkName" --file="$productApk" --content-type="application/vnd.android.package-archive" --remote
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "R2 upload failed" }

# 7. Update app-version.json and deploy both Workers
$localMeta.$Flavor.version = $Version
$localMeta.$Flavor.build = $Build
$localMeta.$Flavor.downloadUrl = "https://pub-f1f9e68cbe124b6b998cb9cb7bb8251f.r2.dev/$apkName"
$localMeta.$Flavor.notes = $Notes
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($verJsonPath, ($localMeta | ConvertTo-Json -Depth 5), $utf8NoBom)

Copy-Item $verJsonPath (Join-Path $root ".local\prod-site\app-version.json") -Force
Copy-Item $verJsonPath (Join-Path $root ".local\staging-site\app-version.json") -Force

npx wrangler deploy --assets=".local/prod-site" --name=dripzy-workforce --compatibility-date=2026-12-01
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "Prod Worker deploy failed" }
npx wrangler deploy --assets=".local/staging-site" --name=dripzy-workforce-test --compatibility-date=2026-12-01
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "Staging Worker deploy failed" }
Pop-Location

Write-Host "PUBLISHED: $apkName (v$Version+$Build) is now live for in-app updates!" -ForegroundColor Green
