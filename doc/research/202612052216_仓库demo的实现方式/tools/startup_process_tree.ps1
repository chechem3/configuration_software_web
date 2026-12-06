# 一次实测的进程快照（只读）：启动器的子树，加上从模拟器 node.exe 往上的父进程链；CPU、内存、线程数取自 Get-Process 的实时值。
# Snapshot of the processes of one traced run. Read-only.
#   default      : subtree of -Root (the launcher the tracer spawned) + chain of parents of the simulator's node.exe,
#                 stopping before -StopPid (the tracer itself); CPU / memory / threads read live with Get-Process
#   -CheckOnly   : just count node.exe processes that look like "the simulator" or "npm run simulate"
param(
  [int]$Root = 0,
  [int]$StopPid = 0,
  [switch]$CheckOnly
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$all = Get-CimInstance Win32_Process
$simRe = 'simulator.index.mjs'
$npmRe = 'npm-cli.js.{0,2}run simulate'
$sims = @($all | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -and $_.CommandLine -match $script:simRe })
$npms = @($all | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -and $_.CommandLine -match $script:npmRe })
if ($CheckOnly) { [pscustomobject]@{ simulators = $sims.Count; npmRunSimulate = $npms.Count } | ConvertTo-Json -Compress; exit 0 }

function Row($c, $kind, $depth) {
  $cpu = $null; $rss = $null; $thr = $null
  try {
    $gp = Get-Process -Id ([int]$c.ProcessId) -ErrorAction Stop
    $cpu = [math]::Round($gp.TotalProcessorTime.TotalMilliseconds, 1)
    $rss = [math]::Round($gp.WorkingSet64 / 1MB, 1)
    $thr = $gp.Threads.Count
  } catch {}
  [pscustomobject]@{
    kind = $kind
    depth = $depth
    name = $c.Name
    pid = [int]$c.ProcessId
    ppid = [int]$c.ParentProcessId
    createdMs = $(if ($c.CreationDate) { ([DateTimeOffset]$c.CreationDate).ToUnixTimeMilliseconds() } else { $null })
    cmd = $c.CommandLine
    cpuMs = $cpu
    rssMb = $rss
    threads = $thr
  }
}

$subtree = @()
if ($Root -gt 0) {
  $queue = New-Object System.Collections.Queue
  $queue.Enqueue(@($Root, 0))
  $seen = @{}
  while ($queue.Count -gt 0 -and $subtree.Count -lt 200) {
    $item = $queue.Dequeue()
    $id = [int]$item[0]; $d = [int]$item[1]
    foreach ($k in @($all | Where-Object { $_.ParentProcessId -eq $id })) {
      $kp = [int]$k.ProcessId
      if ($seen.ContainsKey($kp)) { continue }
      $seen[$kp] = $true
      $subtree += (Row $k 'subtree' ($d + 1))
      if ($d -lt 7) { $queue.Enqueue(@($kp, ($d + 1))) }
    }
  }
}

$chain = @()
if ($sims.Count -gt 0) {
  $cur = $sims[0]
  $seen2 = @{}
  while ($cur -and $chain.Count -lt 12) {
    $cp = [int]$cur.ProcessId
    if ($seen2.ContainsKey($cp)) { break }
    $seen2[$cp] = $true
    if ($StopPid -gt 0 -and $cp -eq $StopPid) { break }
    $chain += (Row $cur 'chain' $chain.Count)
    $ppid = [int]$cur.ParentProcessId
    $cur = $all | Where-Object { $_.ProcessId -eq $ppid } | Select-Object -First 1
  }
}
[pscustomobject]@{ capturedMs = ([DateTimeOffset]::UtcNow).ToUnixTimeMilliseconds(); subtree = $subtree; chain = $chain } | ConvertTo-Json -Compress -Depth 5
