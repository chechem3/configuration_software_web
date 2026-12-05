# Run "npm run demo -- --no-build" the way the README describes, probe the endpoints it prints, then stop the whole process tree.
# Uses the existing web/dist, so run the build first.
param(
  [Parameter(Mandatory=$true)][string]$RepoDir,
  [Parameter(Mandatory=$true)][string]$WorkDir
)
$ErrorActionPreference = 'Stop'
$npm = (Get-Command npm.cmd).Source
$log = Join-Path $WorkDir 'demo_stdout.txt'
$errLog = Join-Path $WorkDir 'demo_stderr.txt'
$p = Start-Process -FilePath $npm -ArgumentList @('run', 'demo', '--', '--no-build') -WorkingDirectory $RepoDir -RedirectStandardOutput $log -RedirectStandardError $errLog -PassThru -WindowStyle Hidden
try {
  Start-Sleep -Seconds 10
  foreach ($u in @('http://127.0.0.1:8080/', 'http://127.0.0.1:8765/', 'http://127.0.0.1:8765/status')) {
    try {
      $r = [System.Net.HttpWebRequest]::Create($u); $r.Proxy = $null; $r.Timeout = 3000
      $resp = $r.GetResponse()
      '{0} -> HTTP {1} ({2} bytes, {3})' -f $u, [int]$resp.StatusCode, $resp.ContentLength, $resp.ContentType
      $resp.Close()
    } catch { '{0} -> FAILED {1}' -f $u, $_.Exception.Message }
  }
} finally {
  if ($p -and -not $p.HasExited) { & taskkill /PID $p.Id /T /F 2>$null | Out-Null }
  Start-Sleep -Milliseconds 1500
}
'--- demo stdout ---'
Get-Content -Encoding UTF8 $log
'--- demo stderr ---'
Get-Content -Encoding UTF8 $errLog
'--- leftover node processes started by the demo ---'
(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -and ($_.CommandLine.Contains('demo.mjs') -or $_.CommandLine.Contains('simulator\index.mjs') -or $_.CommandLine.Contains('vite')) } | Measure-Object).Count
