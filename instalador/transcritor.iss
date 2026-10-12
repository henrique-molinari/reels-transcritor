; Instalador do Transcritor de Reels (Inno Setup 6). Gerado por: npm run build:instalador
; Instala só para o usuário atual, sem permissão de administrador.

#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif
#ifndef StageDir
  #define StageDir "..\build\app"
#endif
#ifndef OutDir
  #define OutDir "..\dist"
#endif

[Setup]
AppId={{6F1B2E7A-4C1D-4E59-9C5B-2B7A8D3E9F41}
AppName=Transcritor de Reels
AppVersion={#AppVersion}
AppPublisher=Transcritor de Reels
DefaultDirName={localappdata}\Programs\Transcritor de Reels
DefaultGroupName=Transcritor de Reels
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir={#OutDir}
OutputBaseFilename=Transcritor-de-Reels-Setup-{#AppVersion}
SetupIconFile={#StageDir}\public\icone.ico
UninstallDisplayIcon={app}\public\icone.ico
UninstallDisplayName=Transcritor de Reels
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes

[Languages]
Name: "ptbr"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na Área de Trabalho"; GroupDescription: "Atalhos:"

[Files]
Source: "{#StageDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\Transcritor de Reels"; Filename: "{app}\runtime\node.exe"; Parameters: """{app}\src\server.js"" --abrir-navegador"; WorkingDir: "{app}"; IconFilename: "{app}\public\icone.ico"; Comment: "Transcreve a fala e o texto na tela de Reels do Instagram"
Name: "{autodesktop}\Transcritor de Reels"; Filename: "{app}\runtime\node.exe"; Parameters: """{app}\src\server.js"" --abrir-navegador"; WorkingDir: "{app}"; IconFilename: "{app}\public\icone.ico"; Comment: "Transcreve a fala e o texto na tela de Reels do Instagram"; Tasks: desktopicon

[Run]
Filename: "{app}\runtime\node.exe"; Parameters: """{app}\src\server.js"" --abrir-navegador"; WorkingDir: "{app}"; Description: "Abrir o Transcritor de Reels agora"; Flags: postinstall nowait skipifsilent

[UninstallRun]
; Encerra o servidor antes de desinstalar (só o node.exe embutido nesta pasta).
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -NonInteractive -Command ""Get-Process node -ErrorAction SilentlyContinue | Where-Object {{ $_.Path -eq '{app}\runtime\node.exe' } | Stop-Process -Force"""; Flags: runhidden; RunOnceId: "PararServidor"

[UninstallDelete]
; Arquivos baixados depois da instalação (modelos ~1,5 GB, yt-dlp, temporários).
Type: filesandordirs; Name: "{app}\models"
Type: filesandordirs; Name: "{app}\bin"
Type: filesandordirs; Name: "{app}\tmp"
Type: filesandordirs; Name: "{app}\logs"
Type: files; Name: "{app}\cookies.txt"
