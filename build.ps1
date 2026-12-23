param([switch]$Test,[switch]$Stage)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
Add-Type -AssemblyName System.IO.Compression.FileSystem,System.Drawing
$version='1.0.3405.78'
if (!(Test-Path webview.zip)) {
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile webview.zip
}
if ((Get-FileHash webview.zip).Hash -ne 'D035807B2AABA871E8C014759626F566E96934E6CE6F0587056EE81D5228C373') {throw 'Unexpected SDK checksum'}
if (!(Test-Path build/sdk)) { Expand-Archive webview.zip -DestinationPath build/sdk }
$lib='build/sdk/lib/net462'
$core="$lib/Microsoft.Web.WebView2.Core.dll"
$forms="$lib/Microsoft.Web.WebView2.WinForms.dll"
$bundle=[IO.File]::Create("$PSScriptRoot/build/bundle.zip")
$zip=[IO.Compression.ZipArchive]::new($bundle,[IO.Compression.ZipArchiveMode]::Create)
function Add-ResourceFile($file,$key){
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Resolve-Path -LiteralPath $file).Path,$key)
}
try {
    foreach ($file in @('index.html','app.js','sidebar.js','workspace.js','quotes.js','writing.js','workspace.css','style.css','shelf.js','pdf-flow.js','shelf.css',$core,$forms,'build/sdk/runtimes/win-x64/native/WebView2Loader.dll')){
        Add-ResourceFile $file (Split-Path $file -Leaf)
    }
    Add-ResourceFile library-view.js library-view.js
    Add-ResourceFile library-view.css library-view.css
    Add-ResourceFile pomodoro.js pomodoro.js
    Add-ResourceFile pomodoro.css pomodoro.css
    Add-ResourceFile card-layout.js card-layout.js
    Add-ResourceFile card-geometry.js card-geometry.js
    Add-ResourceFile restore.html restore.html
    Add-ResourceFile restore.js restore.js
    Add-ResourceFile today.js today.js
    Add-ResourceFile node_modules/gsap/dist/gsap.min.js gsap.min.js
    foreach($asset in 'brand.js','launch.js','launch.css'){Add-ResourceFile $asset $asset}
    Add-ResourceFile today.css today.css
    Add-ResourceFile vista.css vista.css
    Add-ResourceFile scenes.css scenes.css
    foreach($scene in 'linen','jade','walnut','mist','night'){Add-ResourceFile "scene-$scene.png" "scene-$scene.png"}
    Add-ResourceFile planner.js planner.js
    Add-ResourceFile planner.css planner.css
    Add-ResourceFile knowledge.js knowledge.js
    Add-ResourceFile knowledge.css knowledge.css
    foreach($file in @('studio.js','studio.css','roam.js','connections.js','insights.js','desk-tabs.js','motion.js','research.js','tables.js')){Add-ResourceFile $file $file}
    Add-ResourceFile stacks.js stacks.js
    Add-ResourceFile stacks.css stacks.css
    Add-ResourceFile cloth.png cloth.png
    if($Test){Add-ResourceFile test.js test.js}
    Add-ResourceFile build/sdk/LICENSE.txt WebView2-LICENSE.txt
    Add-ResourceFile build/sdk/NOTICE.txt WebView2-NOTICE.txt
    Add-ResourceFile node_modules/vditor/LICENSE vditor/LICENSE
    foreach($pkg in 'foliate-js','pdfjs-dist'){
        $base=(Resolve-Path "node_modules/$pkg").Path
        Get-ChildItem $base -Recurse -File | ForEach-Object {
            $item=$_.FullName.Substring($base.Length+1).Replace('\','/')
            if(($pkg -eq 'foliate-js' -and $item -match '^(vendor/[^/]+\.js|[^/]+\.js|LICENSE)$') -or
               ($pkg -eq 'pdfjs-dist' -and $item -match '^(build/pdf(\.worker)?\.min\.mjs|cmaps/.+|standard_fonts/.+|wasm/.+|LICENSE)$')){
                Add-ResourceFile $_.FullName "$pkg/$item"
            }
        }
    }
    $dist=(Resolve-Path node_modules/vditor/dist).Path
    Get-ChildItem $dist -Recurse -File | ForEach-Object {
        $name=$_.FullName.Substring($dist.Length+1).Replace('\','/')
        if($name -notmatch '^js/i18n/(?!zh_CN)' -and $name -notmatch '\.ts$|^ts/'){
            Add-ResourceFile $_.FullName "vditor/dist/$name"
        }
    }
} finally { $zip.Dispose(); $bundle.Dispose() }

$bmp=[Drawing.Bitmap]::new(128,128)
$g=[Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode='AntiAlias'
$g.TextRenderingHint='AntiAliasGridFit'
$brush=[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#24634e'))
$g.FillRectangle($brush,5,18,118,92)
$g.FillRectangle($brush,18,5,92,118)
foreach($x in 5,97){foreach($y in 5,97){$g.FillEllipse($brush,$x,$y,26,26)}}
$font=[Drawing.Font]::new('Georgia',69,[Drawing.FontStyle]::Italic)
$g.DrawString('A',$font,[Drawing.Brushes]::FloralWhite,16,5)
$g.FillRectangle([Drawing.Brushes]::Wheat,89,5,12,34)
$ms=[IO.MemoryStream]::new()
$bmp.Save($ms,[Drawing.Imaging.ImageFormat]::Png)
$ico=[IO.BinaryWriter]::new([IO.File]::Create("$PSScriptRoot/build/icon.ico"))
$ico.Write([byte[]](0,0,1,0,1,0,128,128,0,0,1,0,32,0))
$ico.Write([int]$ms.Length);$ico.Write([int]22);$ico.Write($ms.ToArray());$ico.Dispose()
$ms.Dispose();$g.Dispose();$bmp.Dispose();$font.Dispose();$brush.Dispose()
$out='ANote.exe'
if($Stage){$out='ANote-new.exe'}
$metadata=Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\UnionMetadata\10.*\Windows.winmd" | Sort-Object FullName -Descending | Select-Object -First 1
if(!$metadata){throw 'Windows 10 SDK metadata is required'}
$flags=@('/win32manifest:ANote.manifest',"/r:$($metadata.FullName)",'/r:System.Runtime.dll','/r:System.Runtime.WindowsRuntime.dll')
if($Test){
    $out="build/test-$([guid]::NewGuid().ToString('N'))/ANote.exe"
    New-Item -ItemType Directory (Split-Path $out) | Out-Null
    $flags+='/define:TEST'
}
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /optimize+ /target:winexe /platform:x64 /win32icon:build/icon.ico /resource:build/bundle.zip,bundle /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:System.Web.Extensions.dll "/r:$core" "/r:$forms" "/out:$out" @flags Desktop.cs DesktopClock.cs Library.cs Catalog.cs Portable.cs Identity.cs History.cs WindowsText.cs
if($LASTEXITCODE){throw "Compilation failed"}
Get-Item $out | Select-Object FullName,Length




