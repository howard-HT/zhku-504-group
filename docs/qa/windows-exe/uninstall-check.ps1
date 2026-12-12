$dir = Join-Path $env:LOCALAPPDATA 'Programs\beishui-zhiqian'
"DIR=" + $dir
if (Test-Path $dir) {
  Get-ChildItem $dir | Select-Object Name, Length | Format-Table -AutoSize
  $u = (Get-ChildItem $dir | Where-Object { $_.Name -like 'Uninstall*' } | Select-Object -First 1).FullName
  "UNINSTALLER=" + $u
  $p = Start-Process -FilePath $u -ArgumentList '/S' -WorkingDirectory $dir -PassThru -Wait
  "EXIT=" + $p.ExitCode
  Start-Sleep -Seconds 3
  "DIR_EXISTS=" + (Test-Path $dir)
  if (Test-Path $dir) { "LEFT=" + ((Get-ChildItem $dir -Recurse | Measure-Object).Count) }
} else {
  "ALREADY_GONE"
}
