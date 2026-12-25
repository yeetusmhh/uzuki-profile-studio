$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    New-Item -ItemType Directory -Force -Path '.build', 'dist' | Out-Null
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
    & npm.cmd run bundle
    if ($LASTEXITCODE -ne 0) { throw 'Bundling failed.' }

    $sdkVersion = '1.0.4443.33'
    $package = Join-Path (Resolve-Path '.build') 'webview2.nupkg'
    if (-not (Test-Path -LiteralPath $package)) {
        $url = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$sdkVersion/microsoft.web.webview2.$sdkVersion.nupkg"
        Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $package
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [System.IO.Compression.ZipFile]::OpenRead($package)
    try {
        $files = @(
            'lib/net462/Microsoft.Web.WebView2.Core.dll',
            'lib/net462/Microsoft.Web.WebView2.WinForms.dll',
            'runtimes/win-x64/native/WebView2Loader.dll'
        )
        foreach ($name in $files) {
            $entry = $archive.GetEntry($name)
            if (-not $entry) { throw "Missing SDK file $name" }
            $inputStream = $entry.Open()
            $outputStream = [System.IO.File]::Create((Join-Path (Resolve-Path 'dist') ([System.IO.Path]::GetFileName($name))))
            try { $inputStream.CopyTo($outputStream) }
            finally { $outputStream.Dispose(); $inputStream.Dispose() }
        }
    } finally { $archive.Dispose() }

    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    if (-not (Test-Path -LiteralPath $compiler)) { throw '.NET Framework C# compiler was not found.' }
    $dist = (Resolve-Path 'dist').Path
    $src = (Resolve-Path 'src').Path
    $icon = (Resolve-Path 'assets/UzukiLogo.ico').Path
    $compilerArgs = @(
        '/nologo', '/target:winexe', '/platform:x64',
        "/win32manifest:$src\app.manifest", "/win32icon:$icon",
        '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll',
        "/reference:$dist\Microsoft.Web.WebView2.Core.dll",
        "/reference:$dist\Microsoft.Web.WebView2.WinForms.dll",
        "/out:$dist\UzukiProfileStudio.exe", "$src\Studio.cs"
    )
    & $compiler @compilerArgs
    if ($LASTEXITCODE -ne 0) { throw 'C# compilation failed.' }
    Copy-Item -LiteralPath 'src/app.config' -Destination 'dist/UzukiProfileStudio.exe.config' -Force
    Copy-Item -LiteralPath 'THIRD-PARTY-NOTICES.txt' -Destination 'dist/THIRD-PARTY-NOTICES.txt' -Force
    Copy-Item -LiteralPath 'ASSETS.md' -Destination 'dist/ASSETS.md' -Force
    Copy-Item -LiteralPath 'LICENSE' -Destination 'dist/LICENSE' -Force
    Write-Host 'Built dist\UzukiProfileStudio.exe'
} finally {
    Pop-Location
}
