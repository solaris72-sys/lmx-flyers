# Creates (or replaces) the "LMX Flyer Runs" scheduled task, which runs sync-runs.mjs every
# 2 minutes while you're logged in. Remove it with: Unregister-ScheduledTask "LMX Flyer Runs"
$vbs = Join-Path $PSScriptRoot "run-sync-hidden.vbs"
$action = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$vbs`""
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 2)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
Register-ScheduledTask -TaskName "LMX Flyer Runs" -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
Write-Host "Scheduled task 'LMX Flyer Runs' installed (every 2 minutes)."
