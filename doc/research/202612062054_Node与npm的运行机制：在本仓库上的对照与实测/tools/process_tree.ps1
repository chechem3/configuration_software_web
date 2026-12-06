# Print a process and all of its descendants with their command lines. Usage: powershell -File process_tree.ps1 <rootPid>
param([int]$RootPid)
$all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine
function Show([int]$Pid0, [int]$Depth) {
  $proc = $all | Where-Object { $_.ProcessId -eq $Pid0 }
  if ($proc) {
    $cmd = if ($proc.CommandLine) { $proc.CommandLine } else { '(读不到命令行)' }
    if ($cmd.Length -gt 200) { $cmd = $cmd.Substring(0, 200) + ' ...' }
    ('  ' * $Depth) + "$($proc.Name) [$Pid0]  $cmd"
  }
  $all | Where-Object { $_.ParentProcessId -eq $Pid0 } | ForEach-Object { Show $_.ProcessId ($Depth + 1) }
}
Show $RootPid 0
