$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot/../..").Path
Push-Location $root
try {
    $dir = (New-Item -ItemType Directory -Path "build/reliability-$([guid]::NewGuid().ToString('N'))").FullName
    Write-Output $dir
    # Faults exist only in these disposable source copies.
    function Copy-WithTestFault($source, $anchor, $code) {
        $text = [IO.File]::ReadAllText((Join-Path $root $source))
        if ([regex]::Matches($text,[regex]::Escape($anchor)).Count -ne 1) { throw "Check fault site in $source" }
        [IO.File]::WriteAllText((Join-Path $dir $source),$text.Replace($anchor,$code))
    }
    Copy-WithTestFault Identity.cs 'foreach(var entry in dir.EnumerateFileSystemInfos())' 'if(dir.FullName==Program.Denied)throw new UnauthorizedAccessException(); foreach(var entry in dir.EnumerateFileSystemInfos())'
    $identity = Join-Path $dir Identity.cs
    $code = [IO.File]::ReadAllText($identity)
    $prompts = [regex]::Matches($code,'owner!=null&&MessageBox\.Show\(owner,summary,"[^"]+",MessageBoxButtons\.YesNo,MessageBoxIcon\.Question,MessageBoxDefaultButton\.Button2\)')
    if ($prompts.Count -ne 1) { throw 'Check migration prompt' }
    [IO.File]::WriteAllText($identity,$code.Replace($prompts[0].Value,'Program.Preview(summary)'))
    Copy-WithTestFault Portable.cs 'expected.Remove(name);' 'expected.Remove(name); if(Program.Stop=="entry")Environment.Exit(86); if(Program.Stop=="io")throw new IOException("synthetic write failure");'
    $portable = Join-Path $dir Portable.cs
    $source = [IO.File]::ReadAllText($portable)
    $move = 'Directory.Move(tmp,dest);'
    if (!$source.Contains($move)) { throw 'Missing publication step' }
    [IO.File]::WriteAllText($portable,$source.Replace($move,'if(Program.Stop=="publish")Environment.Exit(87); '+$move))
    $exe = Join-Path $dir Probe.exe
    & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /target:exe /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:System.Web.Extensions.dll "/out:$exe" "$PSScriptRoot\Probe.cs" $portable "$dir\Identity.cs" Library.cs History.cs Catalog.cs
    if ($LASTEXITCODE) { throw 'Compilation failed' }
    & node "$PSScriptRoot\reader.cjs" $dir fixture
    if ($LASTEXITCODE) { throw 'PDF fixture failed' }
    foreach ($step in 'source','corrupt','original','io','entry','publish','original','retry','restart','original','legacy') {
        & $exe $step
        $expected = switch ($step) { entry {86} publish {87} default {0} }
        if ($LASTEXITCODE -ne $expected) { throw "$step exited with $LASTEXITCODE" }
    }
    & node "$PSScriptRoot\reader.cjs" $dir verify
    if ($LASTEXITCODE) { throw 'Restored reader failed' }
} finally { Pop-Location }
