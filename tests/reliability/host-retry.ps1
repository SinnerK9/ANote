# Run after verify.ps1, before rebuilding bundle.zip. Only use its fresh synthetic transfer.
param([Parameter(Mandatory)][ValidatePattern('^test-[a-f0-9]{32}$')][string]$Run)
$ErrorActionPreference='Stop'
Push-Location "$PSScriptRoot/../.."
try {
    if ($env:ANOTE_EXTRA_VAULT) { throw 'Unexpected vault override' }
    $inputDir=(Resolve-Path "build/$Run").Path
    $src="$inputDir/transfer/ANote-Library"
    $hash=(Get-FileHash "$src/restore-profile.json").Hash
    $dir=(New-Item -ItemType Directory "build/host-retry-$([guid]::NewGuid().ToString('N'))").FullName
    Write-Output $dir
    Copy-Item -LiteralPath $src -Destination "$dir/library" -Recurse
    Copy-Item -LiteralPath "$inputDir/ANote.exe" -Destination "$dir/ANote.exe"
    $seed="$dir/library/restore-profile.json"
    $code=[IO.File]::ReadAllText((Resolve-Path Desktop.cs))
    $anchor='File.Move(Catalog.Seed,Catalog.Seed+".applied");'
    if ([regex]::Matches($code,[regex]::Escape($anchor)).Count -ne 1) { throw 'Check restore completion site' }
    $fault='if(Array.IndexOf(Environment.GetCommandLineArgs(),"--before")>=0)Environment.Exit(88);'+$anchor+'if(Array.IndexOf(Environment.GetCommandLineArgs(),"--after")>=0)Environment.Exit(89);'
    [IO.File]::WriteAllText("$dir\Desktop.cs",$code.Replace($anchor,$fault))
    $metadata=Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\UnionMetadata\10.*\Windows.winmd" | Sort-Object FullName -Descending | Select-Object -First 1
    & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /target:winexe /platform:x64 /resource:build/bundle.zip,bundle /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:System.Web.Extensions.dll /r:build/sdk/lib/net462/Microsoft.Web.WebView2.Core.dll /r:build/sdk/lib/net462/Microsoft.Web.WebView2.WinForms.dll "/out:$dir\Fault.exe" /win32manifest:ANote.manifest "/r:$($metadata.FullName)" /r:System.Runtime.dll /r:System.Runtime.WindowsRuntime.dll /define:TEST "$dir\Desktop.cs" DesktopClock.cs Library.cs Catalog.cs Portable.cs Identity.cs History.cs WindowsText.cs
    if ($LASTEXITCODE) { throw 'Compilation failed' }
    function Invoke-RestoreStep($exe,$step,$expected) {
        $p=Start-Process -FilePath "$dir/$exe" -ArgumentList $step -WorkingDirectory $dir -WindowStyle Hidden -PassThru
        if (!$p.WaitForExit(45000)) { $p.Kill(); throw "Timeout $step" }
        if ($p.ExitCode -ne $expected) { throw "$step returned $($p.ExitCode)" }
    }
    Invoke-RestoreStep Fault.exe --before 88
    if ((Test-Path "$seed.applied") -or (Get-FileHash $seed).Hash -ne $hash) { throw 'Seed lost before rename' }
    'PASS interrupted before seed rename'
    Invoke-RestoreStep Fault.exe --after 89
    if ((Test-Path $seed) -or (Get-FileHash "$seed.applied").Hash -ne $hash) { throw 'Seed not applied once' }
    'PASS resumed and interrupted after rename'
    foreach ($result in 'PASS portable','PASS manual restart') {
        Invoke-RestoreStep ANote.exe --resume 0
        $actual=Get-Content "$dir/result.txt" -Raw -Encoding utf8
        if ($actual -ne $result) { throw "Expected $result got $actual" }
        $actual
    }
    if ((Get-FileHash "$src/restore-profile.json").Hash -ne $hash) { throw 'Source seed changed' }
} finally { Pop-Location }
