# Pastel Launcher 1.0

Prism 스타일의 인스턴스 관리 + Feather 스타일 메인 화면 런처.
화면 `ui/`(HTML/CSS/JS) · 로직 `core.py` · 창 `app.py`(pywebview)

## 실행
    pip install -r requirements.txt
    python app.py
exe 빌드: `build.bat` -> `dist\PastelLauncher.exe` (Windows 10/11, WebView2 필요)

## 사용법
1. 오른쪽 위 닉네임 버튼으로 로그인 (Microsoft는 Azure 앱 ID 필요 / 오프라인은 바로 가능)
2. NEW INSTANCE: 이름, 아이콘, Minecraft 버전(Release/Snapshot/Old), 로더(Vanilla/Fabric/Forge/NeoForge/Quilt),
   로더 버전, .jar 모드 추가 (Fabric은 Fabric API 자동 설치 옵션)
3. INSTANCE: 만든 인스턴스 목록. 카드 클릭 -> 오른쪽에서 PLAY / 편집·모드 / 폴더 열기 / 복제 / 삭제 (더블클릭=바로 실행)
4. 편집·모드: 모드 켜기/끄기/삭제, JAR 추가, Modrinth 검색 후 설치(필수 의존성 자동 설치), 버전/로더/메모리/JVM 인자 변경

첫 실행 때 해당 버전의 게임 파일, Java, 로더를 자동 설치합니다 (이후엔 오프라인 실행 가능).

## 저장 위치
`%APPDATA%\PastelLauncher\`
- `shared/` 마인크래프트 본체, 라이브러리, 에셋, Java (모든 인스턴스 공유)
- `instances/<이름>/minecraft/` 인스턴스별 mods, saves, config

## 꾸미기
- 배경: 360도 파노라마가 천천히 회전합니다 (`ui/assets/panorama.jpg`, 3가지 색감은 `ui/assets/panorama_alt/`).
  회전 속도/방향/시야각은 `ui/pano.js` 맨 위 `CFG` 숫자만 바꾸면 됩니다 (`secondsPerTurn` = 한 바퀴 걸리는 초).
  색감 교체: `python dev/panogen/make_panorama_js.py ui/assets/panorama_alt/baby_blue.jpg`
  새 영상으로 만들기: `dev/panogen/README.txt`
- 로고: `ui/assets/logo.svg`
- 메뉴: `ui/app.js` 맨 위 `MENU` 배열 / 아이콘 색: `PAL`
- 색/폰트/크기: `ui/style.css`

## 개발용 미리보기
`dev/preview_mock.js`는 브라우저에서 화면만 볼 때 쓰는 가짜 백엔드입니다 (앱에는 포함되지 않음).

## 참고
- 모드 jar(예: Aurora)는 런처에 포함하지 않습니다. 사용자가 직접 추가하세요 (제작자 라이선스를 확인하세요).
- Microsoft 로그인은 Azure 앱 등록과 Mojang 승인이 필요할 수 있습니다.

## 가장 쉬운 설치 (파이썬 설치 필요 없음)
압축을 푼 폴더의 `Install_Pastel_Launcher.bat` 더블클릭 → 필요한 파이썬을 런처 전용으로 자동 다운로드(약 11MB) + 패키지 설치 + 바탕화면/시작 메뉴 아이콘 생성 → 바로 실행됩니다. 인터넷이 필요하고 처음엔 1~3분 걸립니다.
삭제: `Uninstall_Pastel_Launcher.bat` (게임 데이터는 `%APPDATA%\PastelLauncher` 에 남습니다).

## 실행하는 법
- **바로 실행**: Python 3.12 설치(설치 화면에서 "Add python.exe to PATH" 체크) → 압축을 푼 폴더의 `run.bat` 더블클릭 (처음에는 패키지를 설치해서 몇 분 걸립니다).
- **앱처럼 설치**: 아래 `make_installer.bat`.
- 창 버튼(최소화/최대화/닫기), 제목 줄 더블클릭 = 최대화, **F11 = 전체화면**.

## 설치 프로그램 만들기 (Windows)
1. Python 3.10+ 설치 (설치 화면에서 "Add python.exe to PATH" 체크)
2. `make_installer.bat` 더블클릭 → 완료되면 `installer_output\PastelLauncher-Setup.exe` 가 생깁니다.
3. 그 파일을 실행하면 설치되고 **바탕화면/시작 메뉴에 Pastel Launcher 아이콘**이 생겨서 더블클릭으로 실행됩니다. 친구에게도 이 파일만 주면 됩니다. (설치할 때 Python 은 필요 없습니다.)
- 앱 아이콘은 흰 배경 로고(`packaging/icon.png`, `pastel.ico`).
- Inno Setup 이 없으면 winget 으로 자동 설치를 시도합니다. 로컬에서 못 돌리면 GitHub Actions(`Build Windows installer`)로도 만들 수 있습니다.
- Windows 10/11 에는 WebView2 가 기본으로 들어 있습니다 (화면 표시에 필요).

## Microsoft 로그인
- 로그인 버튼 → 로그인 창이 열리고, 끝나면 자동으로 닫힙니다 (URL 붙여넣기 없음).
- Azure 앱 ID 가 필요합니다. 자세한 절차는 `MS_LOGIN_GUIDE.md` 와 설정 창에 있습니다. 새 앱은 Mojang 승인(aka.ms/mce-reviewappid)이 있어야 로그인이 됩니다.
- `client_id.txt` 에 ID 를 적어 두고 설치 프로그램을 만들면 사용자는 입력할 필요가 없습니다.

## FPS 최적화 (Pastel)
- **내장 FPS 모드**: Fabric/Quilt = Fabric API, Sodium, Lithium, FerriteCore, EntityCulling, ImmediatelyFast, ModernFix, Krypton, Sodium Extra / Forge = Embeddium 등 / NeoForge = Sodium(또는 Embeddium) 등. 켜고 끄는 옵션 없이 항상 적용되고, 모드 탭에서도 잠겨 있습니다.
  처음 받을 때 SHA-512 검증 후 `modcache` 에 보관하므로 파일이 지워져도 오프라인에서 복구되고, 하루에 한 번 최신 호환 버전으로 갱신하며 옛 파일은 자동 정리합니다. 해당 MC 버전용 파일이 없는 모드는 건너뜁니다.
- **렌더러 선택(Fabric)**: OpenGL(Sodium 계열) 또는 Vulkan(VulkanMod, 실험적). 서로 같이 쓸 수 없어서 바꾸면 다음 실행 때 모드 세트가 교체됩니다.
- **JVM 최적화 플래그**: G1GC 튜닝 + `-XX:-DontCompileHugeMethods` (인스턴스 설정에서 끌 수 있음). 메모리는 램에 맞춰 2~6GB 추천.
- **자동 제한 없음**: 렉이 걸리면 FPS를 제한하거나 렌더거리를 낮추는 식의 자동 조절은 넣지 않았습니다. 새 인스턴스에는 `options.txt` 가 없을 때만 최대 FPS 무제한 + VSync 끔만 써 줍니다.
- 게임 프로세스 우선순위 '보통 이상', 게임 실행 중 런처 최소화 + 배경 렌더링 정지(설정에서 끌 수 있음).
- Vanilla 인스턴스는 모드를 쓸 수 없어서 JVM 옵션만 적용됩니다.
