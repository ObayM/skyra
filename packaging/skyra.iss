[Setup]
AppId={{6F1C2B7E-3D48-4C59-9A0B-5E2F8D7C4A13}
AppName=Skyra
AppVersion={#Version}
AppPublisher=Skyra
DefaultDirName={localappdata}\Programs\Skyra
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputBaseFilename=Skyra-Setup-x64
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\skyra.exe
WizardStyle=modern
Compression=lzma2/ultra64
SolidCompression=yes
CloseApplications=force

[Tasks]
Name: desktopicon; Description: "Add a desktop shortcut"; Flags: unchecked

[InstallDelete]
Type: filesandordirs; Name: "{app}\helper"
Type: filesandordirs; Name: "{app}\limn"

[Files]
Source: "{#Source}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\Skyra"; Filename: "{app}\skyra.exe"
Name: "{autodesktop}\Skyra"; Filename: "{app}\skyra.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\skyra.exe"; Description: "Open Skyra"; Flags: nowait postinstall
