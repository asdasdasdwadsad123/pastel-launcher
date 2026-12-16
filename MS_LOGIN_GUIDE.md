# Microsoft 로그인 설정 가이드 (처음부터 끝까지)

Pastel Launcher로 멀티플레이(온라인 서버)에 들어가려면 Microsoft 로그인이 필요하고,
그러려면 **나만의 Azure 앱 ID**와 **Mojang 승인**이 필요합니다. (오프라인 모드는 온라인 서버에 못 들어갑니다.)

## 0. 준비물
- Minecraft: Java Edition을 구매한 Microsoft 계정 (게임을 가진 계정으로만 멀티플레이 가능)

## 1. Azure 포털에서 앱 등록 (무료, 비밀번호/암호 만들 필요 없음)
1. https://portal.azure.com 접속 → Microsoft 계정으로 로그인
   (처음이면 가입/디렉터리 안내 화면이 나올 수 있습니다. 앱 등록 자체는 요금이 들지 않는 기능입니다.)
2. 위쪽 검색창에 **앱 등록** 입력 → 결과에서 "앱 등록" 클릭 → **+ 새 등록**
3. **이름**: `Pastel Launcher` (이름에 "Minecraft"를 넣지 마세요. Mojang 규칙으로 문제가 된 사례가 있습니다.)
4. **지원되는 계정 유형**: **개인 Microsoft 계정만** 선택
5. **리디렉션 URI (선택)**: 왼쪽 드롭다운에서 **공용 클라이언트/네이티브(모바일 및 데스크톱)** 선택,
   입력칸에 `https://login.live.com/oauth20_desktop.srf`
6. **등록** 클릭
7. 열린 "개요" 화면에서 **애플리케이션(클라이언트) ID**(xxxxxxxx-xxxx-... 형태)와 **디렉터리(테넌트) ID**를 메모장에 복사
8. 왼쪽 메뉴 **인증** → 아래쪽 **고급 설정** → **공용 클라이언트 흐름 허용**을 **예**로 → **저장**
9. API 권한, 인증서 및 암호는 건드리지 않아도 됩니다.

## 2. Mojang(Microsoft)에 승인 신청
2023년 5월 이후 만든 앱은 승인을 받아야 마인크래프트 서비스에 로그인할 수 있습니다.
1. https://aka.ms/mce-reviewappid 열기 (신청 양식)
2. 양식에 앱 정보를 입력합니다. (양식 칸은 제가 직접 열어보지 못해서, 보통 요구되는 항목 기준으로 적습니다)
   - 앱 이름: `Pastel Launcher`
   - 클라이언트 ID / 테넌트 ID: 1단계 7번에서 복사한 값
   - 용도 설명 (영어 권장), 예:
     > A small personal Minecraft: Java Edition launcher for myself and a few friends. It signs users in with their own Microsoft account (authorization code flow, public client, no client secret), obtains the Minecraft access token, and launches the game. No user data is collected, stored on a server, or sold. Not distributed commercially.
   - 연락용 이메일: 결과를 받을 수 있는 주소
3. 제출 후 기다립니다. 보고된 사례들에서는 주 단위로 검토하고 이메일로 결과를 준다고 하며, "며칠~몇 주"가 걸린다고 합니다. 승인이 보장되지는 않습니다.

## 3. 승인 후 런처에 적용
- 방법 A: 런처 설정(톱니바퀴) → Azure 앱 ID 칸에 클라이언트 ID 붙여넣기 → 저장 → 계정 → "Microsoft 계정으로 로그인"
- 방법 B (친구에게 배포할 때): 프로젝트 폴더의 `client_id.txt`에 ID 한 줄을 적고 `make_installer.bat`으로 설치 프로그램을 만들면 친구는 입력할 필요 없이 로그인 버튼만 누르면 됩니다.
- 승인 전에 로그인하면 "Invalid app registration" 오류가 납니다. 신청이 안 됐거나 아직 승인 전이라는 뜻입니다.

## 4. 기다리는 동안
- 오프라인 모드로 싱글플레이와 오프라인(비정품 허용) 서버는 이용할 수 있습니다. 온라인 서버는 안 됩니다.
- 다른 런처의 앱 ID를 빌려 쓰는 것은 권하지 않습니다 (약관 문제, 계정 제재 위험).
