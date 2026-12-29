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

## Review 专项复测

在根目录按影响选择，串行运行。命令中的两个目录名均为占位符，只能替换为对应脚本本次输出的合成目录末级名称。不要传入真实库目录。

```powershell
# 紧接 verify.ps1，期间不能重新构建或更换 build/bundle.zip
.\tests\reliability\host-retry.ps1 -Run 'test-32位编号'

# 独立合成来源和恢复包，随后在同一轮恢复结果上检查配置
.\tests\reliability\run.ps1
node tests/reliability/profile.cjs 'reliability-32位编号'

# 独立的无头界面检查
node tests/review/background.cjs
```

- [宿主重试](../../tests/reliability/host-retry.ps1) 复制本轮 transfer 目录下的合成库，在配置改名前后分别中断隐藏测试进程，再用原测试版重开两次。运行前确认未设置 ANOTE_EXTRA_VAULT。通过时依次报告两次中断、PASS portable 和 PASS manual restart。
- [资料与恢复](../../tests/reliability/run.ps1) 在 build 和系统临时目录生成合成文件，只在新建测试子目录临时拒绝当前用户列目录，随后恢复并核对权限。输出 Different drives 才表明跨盘符。保留中断现场，复测另建目录。若环境不支持真实权限拒绝，不能将注入结果计作真实拒绝。
- [配置重试](../../tests/reliability/profile.cjs) 使用无头 Edge 和本机回环服务，核对阶段 0–3 及 PASS。[界面检查](../../tests/review/background.cjs) 使用无头 Chrome，核对 failed 为空。两者使用独立浏览器配置，不能替代实窗及体验验收。
