$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$output=./build.ps1 -Test
$exe=$output.FullName
$root=Split-Path $exe
$root
New-Item -ItemType Directory "$root/library" | Out-Null
'{"rev":1,"folders":["旧分类"],"notes":[{"id":"6c9e4dbd-8bf3-46e0-883c-ad3661ecfaf6","title":"测试","time":1,"folder":"旧分类","body":"测试内容"}]}' | Set-Content "$root/library/notes.json" -Encoding utf8
. ./fixtures.ps1
foreach($expected in 'PASS','PASS restart'){
    $proc=Start-Process -FilePath $exe -WorkingDirectory $root -WindowStyle Hidden -PassThru
    if(!$proc.WaitForExit(75000)) { $proc.Kill(); throw "Test timed out $root" }
    $result=Get-Content -Raw "$root/result.txt"
    if($result -ne $expected){throw $result}
    $result
    Get-Content "$root/display.txt"
}
$portableRoot=New-Item -ItemType Directory "$root/portable-test"
Copy-Item -LiteralPath $exe -Destination $portableRoot.FullName
Copy-Item -LiteralPath "$root/transfer/ANote-Library" -Destination "$root/portable-test/library" -Recurse
$portable=Start-Process -FilePath "$root/portable-test/ANote.exe" -WorkingDirectory $portableRoot.FullName -WindowStyle Hidden -PassThru
if(!$portable.WaitForExit(40000)){ $portable.Kill();throw "Portable restore timed out $root" }
$result=Get-Content -Raw "$root/portable-test/result.txt"
if($result -ne 'PASS portable'){throw $result}
$result
$again=Start-Process -FilePath "$root/portable-test/ANote.exe" -WorkingDirectory $portableRoot.FullName -WindowStyle Hidden -PassThru
if(!$again.WaitForExit(40000)){ $again.Kill();throw "Manual restart timed out $root" }
$result=Get-Content -Raw "$root/portable-test/result.txt"
if($result -ne 'PASS manual restart'){throw $result}
$result
$mirror="$root/mirror/ANote-Backup"
$log=Get-Content "$mirror/Study.json" -Raw -Encoding utf8 | ConvertFrom-Json
if($log.schema -ne 1 -or !$log.projects.Count){throw 'Missing project backup'}
'PASS study backup'
if(!(Test-Path "$mirror/Notes/*.md") -or !(Test-Path "$mirror/assets/*.png")){throw 'Missing mandatory backup'}
if(!(Test-Path "$mirror/Sources/*/*.epub") -or !(Test-Path "$mirror/Books.json")){throw 'Missing optional backup'}
$snapshot=Get-Content -Raw "$mirror/ANote-index.json" -Encoding utf8 | ConvertFrom-Json
if($snapshot.notes[0].links -or $snapshot.notes[0].folders -or $snapshot.hasBooks){throw 'Optional fields not disabled'}
'PASS selective backup'
$restored=New-Item -ItemType Directory "$root/restored"
Copy-Item -LiteralPath $exe -Destination $restored.FullName
Copy-Item -LiteralPath $mirror -Destination "$root/restored/library" -Recurse
$proc=Start-Process -FilePath "$root/restored/ANote.exe" -WorkingDirectory $restored.FullName -WindowStyle Hidden -PassThru
if(!$proc.WaitForExit(30000)) { $proc.Kill(); throw 'Restore timed out' }
$result=Get-Content -Raw "$root/restored/result.txt"
if($result -ne 'PASS restart'){throw $result}
'PASS Markdown backup restore'
$archive=[IO.Compression.ZipFile]::OpenRead("$root/backup.zip")
try {
    if(!$archive.GetEntry('Study.json')){throw 'Missing study export'}
    $records=Get-Content -Raw "$mirror/Books.json" -Encoding utf8 | ConvertFrom-Json
    $bookRecord=$records.PSObject.Properties | ForEach-Object { $_.Value } | Where-Object { $_.spine -eq 'DDIA' } | Select-Object -First 1
    if($bookRecord.source -ne '测试来源'){throw 'Missing custom book source'}
    $cover=$bookRecord.coverAsset
    if(!$cover -or !(Test-Path -LiteralPath "$mirror/$cover") -or !$archive.GetEntry($cover)){throw 'Missing custom cover'}
    foreach($entry in $archive.Entries){
        $entry.FullName
        if ($entry.Name.EndsWith('.md')){
            $reader=[IO.StreamReader]::new($entry.Open())
            $text=$reader.ReadToEnd()
            $reader.Dispose()
            $prefix='../'*($entry.FullName.Split('/').Count-1)
            if(!$text.Contains("]("+$prefix+"assets/")){throw "Bad relative path $text"}
        }
    }
    if(@($archive.Entries | Where-Object {$_.Name.EndsWith('.md')}).Count -ne 2){throw 'Wrong note count'}
}finally{$archive.Dispose()}
$fresh=New-Item -ItemType Directory "$root/fresh"
Copy-Item -LiteralPath $exe -Destination $fresh.FullName
$proc=Start-Process -FilePath "$root/fresh/ANote.exe" -WorkingDirectory $fresh.FullName -WindowStyle Hidden -PassThru
if(!$proc.WaitForExit(35000)) { $proc.Kill(); throw 'Fresh start timed out' }
if(Test-Path "$root/fresh/result.txt"){throw (Get-Content "$root/fresh/result.txt" -Raw)}
$note=(Get-Content "$root/fresh/library/notes.json" -Raw -Encoding utf8 | ConvertFrom-Json).notes[0]
if($note.title -ne '第一篇' -or $note.folders.Count -ne 2 -or $note.body.Trim() -ne '关闭前最后一行'){throw 'Close did not persist the current note'}
'PASS clean install and immediate close'
foreach($scene in 'night','plain','off'){
    $proc=Start-Process -FilePath "$root/fresh/ANote.exe" -WorkingDirectory $fresh.FullName -WindowStyle Hidden -PassThru
    if(!$proc.WaitForExit(30000)){ $proc.Kill();throw "Launch timed out $scene" }
    $result=Get-Content -Raw "$root/fresh/result.txt"
    if($result -ne "PASS $scene"){throw $result}
    $result
    if($scene -ne 'off'){Copy-Item "$root/fresh/identity.png" "$root/launch-$scene.png"}
}

