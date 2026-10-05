' Runs sync-runs.mjs with no console window (used by the "LMX Flyer Runs" scheduled task)
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run "cmd /c cd /d """ & dir & """ && node sync-runs.mjs", 0, False
