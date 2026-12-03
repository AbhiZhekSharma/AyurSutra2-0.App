Option Explicit

Dim shell, files, script, powershell, command
Set shell = CreateObject("WScript.Shell")
Set files = CreateObject("Scripting.FileSystemObject")
script = files.BuildPath(files.GetParentFolderName(WScript.ScriptFullName), "AYURSUTRA_LOCAL.ps1")
powershell = shell.ExpandEnvironmentStrings("%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe")
command = """" & powershell & """ -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File """ & script & """ -Action Run"
WScript.Quit shell.Run(command, 0, True)
