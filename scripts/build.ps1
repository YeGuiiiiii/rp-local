param([string]$Version = '2.9.227')
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$buildAlias = if ($env:RP_BUILD_ALIAS) { $env:RP_BUILD_ALIAS } else { Join-Path $env:USERPROFILE '.cache\rphub-local-build' }
if (!(Test-Path -LiteralPath $buildAlias)) {
    New-Item -ItemType Junction -Path $buildAlias -Target $projectRoot | Out-Null
}
$junction = Get-Item -LiteralPath $buildAlias
if ([IO.Path]::GetFullPath($junction.Target) -ne [IO.Path]::GetFullPath($projectRoot)) {
    throw 'Build junction points to another project.'
}
$java = (Get-ChildItem "$buildAlias\.tools\java" -Directory | Select-Object -First 1).FullName
$javaExe = Join-Path $java 'bin\java.exe'
$keytool = Join-Path $java 'bin\keytool.exe'
$signingDir = Join-Path $buildAlias '.signing'
New-Item -ItemType Directory -Force -Path $signingDir | Out-Null
$configPath = Join-Path $signingDir 'local.json'
if (!(Test-Path -LiteralPath $configPath)) {
    $password = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24))
    @{ password = $password; alias = 'rplocal' } | ConvertTo-Json | Set-Content -LiteralPath $configPath -Encoding utf8
}
# PS 5.1 默认按 ANSI 读，签名备注里的中文会把 JSON 读坏（ConvertFrom-Json 报无效字符）。
$signing = Get-Content -LiteralPath $configPath -Raw -Encoding UTF8 | ConvertFrom-Json
$env:RP_LOCAL_KEY_PASSWORD = $signing.password
$keystore = Join-Path $signingDir 'rplocal.p12'
if (!(Test-Path -LiteralPath $keystore)) {
    & $keytool -genkeypair -storetype PKCS12 -keystore $keystore '-storepass:env' RP_LOCAL_KEY_PASSWORD '-keypass:env' RP_LOCAL_KEY_PASSWORD -alias $signing.alias -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=RP Local Personal Build'
    if ($LASTEXITCODE -ne 0) { throw 'Key generation failed.' }
}
& node "$PSScriptRoot\build-stream.cjs"
if ($LASTEXITCODE -ne 0) { throw 'Streaming import build failed.' }
& node "$PSScriptRoot\compile-ui.cjs"
if ($LASTEXITCODE -ne 0) { throw 'UI compilation failed.' }
& node "$PSScriptRoot\check-resources.mjs"
if ($LASTEXITCODE -ne 0) { throw 'Resource audit failed.' }
$stagedSite = [IO.Path]::GetFullPath("$projectRoot\android\assets\local-site")
$stagingRoot = [IO.Path]::GetFullPath("$projectRoot\android\assets") + [IO.Path]::DirectorySeparatorChar
if (!$stagedSite.StartsWith($stagingRoot, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Generated asset directory is outside the build workspace.'
}
if (Test-Path -LiteralPath $stagedSite) { Remove-Item -LiteralPath $stagedSite -Recurse -Force }
Copy-Item -LiteralPath "$projectRoot\web" -Destination $stagedSite -Recurse
# [2.9.211] index.html 里的 RP_LOCAL_VERSION / RP_LOCAL_RELEASE 是写死的，之前几版忘了跟 apktool.yml 同步：
# 已是最新版的用户会被提示「有更新」，点下载又被原生判成「更新包信息不匹配」。出包时按 apktool.yml 重写，
# 只改暂存副本，不动源码。
$stagedIndex = Join-Path $stagedSite 'index.html'
if (Test-Path -LiteralPath $stagedIndex) {
    $apktoolText = [IO.File]::ReadAllText("$projectRoot\android\apktool.yml")
    # [2.9.224] 原来写的是 'versionCode://s*(//d+)'：PowerShell 单引号串里 //s 与 //d 是字面量，
    #   不是正则转义，匹配不上 'versionCode: 536'，整个盖章块被静默跳过 —— 包内版本戳停在上一版，
    #   用户会看到「有更新」而下载被原生判成「更新包信息不匹配」。
    $stampCode = [regex]::Match($apktoolText, 'versionCode:\s*(\d+)').Groups[1].Value
    $stampName = [regex]::Match($apktoolText, "versionName:\s*'([^']+)'").Groups[1].Value
    if ($stampCode -and $stampName) {
        $stagedHtml = [IO.File]::ReadAllText($stagedIndex)
        $stagedHtml = [regex]::Replace($stagedHtml, "window\.RP_LOCAL_VERSION\s*=\s*'[^']*'", "window.RP_LOCAL_VERSION = '$stampName'")
        $stagedHtml = [regex]::Replace($stagedHtml, 'window\.RP_LOCAL_RELEASE\s*=\s*\d+', "window.RP_LOCAL_RELEASE = $stampCode")
        [IO.File]::WriteAllText($stagedIndex, $stagedHtml, (New-Object System.Text.UTF8Encoding($false)))
        Write-Host "stamped version $stampName / $stampCode"
    }
}
Copy-Item -LiteralPath "$projectRoot\LICENSE" -Destination "$projectRoot\android\assets\RP-Hub-LICENSE.txt" -Force
& "$PSScriptRoot\compile-native.ps1"
$unsigned = Join-Path $buildAlias ".tools\rp-local-$Version.apk"
& $javaExe '-Dfile.encoding=UTF-8' -jar "$buildAlias\.tools\apktool.jar" b -f "$buildAlias\android" -o $unsigned
if ($LASTEXITCODE -ne 0) { throw 'APK build failed.' }
# [2026-11-13 闪退事故] 旧实现用 .NET ZipArchive Update 模式改 zip：一旦 System.IO.Compression
# 被显式 Add-Type，.NET 会把整个包重新编码（flags 变 0x8、声明 bit3 却不写 descriptor），
# Android 原生 zip 解析器读到即 abort —— 2.9.044/045/046 三包装机即死，均由此装配差异造成。
# 现改用 finalize-apk.py：apktool 条目按原始字节搬运，只追加 classes2.dex，与 2.9.043 同构。
& python "$PSScriptRoot\finalize-apk.py" $unsigned "$buildAlias\.tools\native-dex\classes.dex" $unsigned
if ($LASTEXITCODE -ne 0) { throw 'APK finalize failed.' }
# [2.9.203] apktool + finalize 的产物没有 4 字节对齐，Android 11+ 直接装不上（MIUI 报安装失败 -124
# 「与系统不兼容」）。对齐必须放在签名之前：v2/v3 签名覆盖条目偏移，签完再对齐就验不过。
$zipalign = (Get-ChildItem "$buildAlias\.tools\build-tools-r34" -Recurse -Filter 'zipalign.exe' | Select-Object -First 1).FullName
if (-not $zipalign) { throw 'zipalign is missing.' }
$aligned = Join-Path $buildAlias ".tools\rp-local-$Version-aligned.apk"
& $zipalign -f -p 4 $unsigned $aligned
if ($LASTEXITCODE -ne 0) { throw 'APK alignment failed.' }
# [2.9.203] .tools\signer.jar 是新版 apksigner（子命令式）：旧的 `--apks/--ksAlias/--overwrite`
# 写法直接报 Unsupported command: --apks，改成 `sign --ks --ks-key-alias`，原地签名。
& $javaExe '-Dfile.encoding=UTF-8' -jar "$buildAlias\.tools\signer.jar" sign --ks $keystore --ks-key-alias $signing.alias --ks-pass "pass:$($signing.password)" --key-pass "pass:$($signing.password)" $aligned
if ($LASTEXITCODE -ne 0) { throw 'APK signing failed.' }
$final = Join-Path $projectRoot "dist\RP-local-$Version.apk"
Copy-Item -LiteralPath $aligned -Destination $final -Force
$hash = (Get-FileHash -LiteralPath $final -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  RP-local-$Version.apk" | Set-Content -LiteralPath "$projectRoot\dist\SHA256SUMS-$Version.txt" -Encoding ascii
Remove-Item Env:\RP_LOCAL_KEY_PASSWORD
Get-Item -LiteralPath $final | Select-Object FullName, Length
