# 合成库检查指南

从项目根目录串行运行。先确认没有并发构建。verify.ps1 调用 build.ps1 -Test，重写 build/bundle.zip 并生成 build/test-随机号/ANote.exe。禁止启动根目录程序做验证。按改动选择检查，明确记录跳过项。旧清单只检测所列文件变化，不含文档、新文件和 EXE，不能用于回退。

需 Windows、WebView2 Runtime、.NET Framework 64 位编译器和 Node。依赖缺失时按锁文件在隔离副本准备 npm ci，避免覆盖原依赖。build.ps1 缺 webview.zip 会联网取 SDK。分开运行，verify.ps1 会启动隐藏窗口并打印新测试目录。仅向 MCP 测试传其合成目录。

```powershell
Get-Content docs/SOURCE-20261224.sha256 -Encoding utf8 | ForEach-Object {
  $hash,$file = $_ -split '  ',2
  if (!(Test-Path -LiteralPath $file) -or (Get-FileHash -LiteralPath $file).Hash -ne $hash) { $file }
}
Get-ChildItem -File *.js,*.cjs | ForEach-Object { node --check $_.FullName; if ($LASTEXITCODE) { throw $_.Name } }
node test-card-geometry.cjs
.\verify.ps1
# node test-mcp.cjs <上一步打印的测试目录>
$out = "build/IdentityTests-$([guid]::NewGuid().ToString('N')).exe"
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /target:exe /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:System.Web.Extensions.dll "/out:$out" IdentityTests.cs Portable.cs Identity.cs Library.cs History.cs Catalog.cs
if ($LASTEXITCODE -eq 0) { & $out }
```
