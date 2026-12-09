# 가을야구연구소 배포 가이드

카카오톡 연결 및 광고 등록 상세 절차는 [SHARING-ADS.md](./SHARING-ADS.md)를 참고하세요.

## 현재 배포 상태

**https://fallball-lab.pages.dev** 로 공개되어 있습니다. Cloudflare Pages 프로젝트 `fallball-lab`, 계정 the owner account.

갱신은 명령 한 줄입니다. `wrangler login`은 이미 되어 있습니다.

```sh
node scripts/collect-postseason.mjs --write   # 실제 결과 수집
npx playwright test                           # 검증
npm run build
npx wrangler pages deploy dist --project-name=fallball-lab --branch=main
```

`--force`는 프로젝트 생성 때만 필요했고 이후 명령에는 쓰지 않습니다. 대시보드는 https://dash.cloudflare.com 에서 열 수 있습니다.

## 가장 빠른 공개: Cloudflare Pages 직접 업로드

1. 로컬에서 `npm ci`, `npm run build` 실행.
2. Cloudflare 로그인 → Workers & Pages → Create application → Pages → Direct Upload.
3. **dist 폴더**를 업로드하고 프로젝트 이름을 지정해 Deploy. 소스 폴더 전체를 올리지 않습니다.
4. 발급된 `프로젝트.pages.dev` 주소에서 승패 선택, 새로고침, 공유 링크를 다른 브라우저에서 확인.
5. 원하는 도메인이 있으면 Custom domains에서 연결.

별도 API 서버나 DB는 필요 없습니다. 이 작업에서는 계정 연결·공개 배포·도메인 구매를 수행하지 않았습니다.

반복 업데이트가 많으면 처음부터 Git integration으로 GitHub 저장소를 연결하세요. Build command `npm run build`, output `dist`, root는 프로젝트 루트입니다. 직접 업로드 프로젝트는 이후 Git 연동 프로젝트로 전환할 수 없으므로 새 프로젝트가 필요합니다.

공식 안내: [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/), [Vite 배포 설정](https://developers.cloudflare.com/pages/framework-guides/deploy-a-vite3-project/).

## Vercel 대안

Git 저장소 Import → Framework Vite → build `npm run build` → output `dist` → Deploy. `vercel.json` 포함.

**광고 수익화 사이트는 Vercel Hobby의 비상업적 개인용 제한을 확인하세요.** 수익화에는 적합한 유료 플랜/약관 확인이 필요합니다. [Vercel Hobby 정책](https://vercel.com/docs/plans/hobby), [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite).

## 경기 데이터 갱신

현재는 **2026-09-13 경기 종료 스냅샷**입니다. 실시간 자동 갱신 서비스는 아닙니다.

```sh
# 로컬 Chrome 필요. 수집과 검증 모두 성공한 경우에만 기존 JSON 교체
node scripts/collect-postseason.mjs --write
npx playwright test tests/postseason.spec.js
npm run build
```

업데이트한 dist 재업로드 또는 Git 연동 배포를 실행합니다. 서버 빌드 때마다 KBO에 요청하지 않습니다. 하루 경기 종료 후 갱신을 권장하며, 운영 자동화는 소스 이용 조건과 안정성을 확인한 뒤 별도로 설정하세요. 수집 실패 시 기존 스냅샷을 유지합니다.

리눅스에서 Chrome 대신 Playwright Chromium을 사용할 경우 `npx playwright install chromium` 후 `KBO_BROWSER=chromium node scripts/collect-postseason.mjs --write`. 수집 스크립트는 공식 순위·상대전적·3~11월 정규시즌 일정을 조회합니다. 시즌/HTML 변경은 수집기 유지보수가 필요합니다. 잔여분은 팀 간 16경기 가정이며 홈/원정은 추론하지 않습니다.

## 자동 갱신 (매일 16:00~23:50, 10분 간격)

macOS LaunchAgent `com.example.fallball-lab.update`가 10분 간격 48회 `scripts/auto-update.mjs`를 실행합니다. 시각을 넓게 잡되 **실제로 일할 때만 일하도록** 스크립트가 스스로 판단합니다.

각 회차는 순서대로 확인합니다.
1. 기준일이 이미 오늘이면 → 종료
2. **오늘 마지막 경기 시작 시각 + 2시간 30분** 전이면 → 종료. 시작 시각은 스냅샷의 편성 일정에서 읽으므로 평일(18:30 → 21:00부터)과 주말(14:00 → 16:30부터)이 자동으로 달라집니다
3. 오늘 편성 경기가 없으면 → 밀린 날짜 확인용으로 **하루 한 번만** 수집
4. 수집(약 15초) 후 `version`(내용 해시)이 같으면 → 배포 없이 종료
5. 달라졌을 때만 스냅샷 교체 → 전체 테스트 → 빌드 → 배포

어느 단계든 실패하면 **이전 스냅샷으로 되돌리고 배포하지 않습니다.** 사이트는 마지막 정상 상태를 유지합니다. 20분짜리 락으로 회차가 겹치지 않으며, 중간에 빠져나가도 락은 항상 해제됩니다. 기록은 `logs/auto-update.log`.

연장전으로 자정을 넘긴 경기는 그날 창에서 놓치고 다음 날 16:00 창에서 잡습니다.

```sh
launchctl list | grep fallball                 # 등록 확인
launchctl start com.example.fallball-lab.update # 지금 1회 실행
tail -f logs/auto-update.log                   # 진행 보기
node scripts/auto-update.mjs --dry             # 배포 없이 변경 여부만 확인
launchctl unload ~/Library/LaunchAgents/com.example.fallball-lab.update.plist  # 중지
```

**이 맥이 켜져 있고 인터넷에 연결돼 있어야 동작합니다.** 잠들어 있으면 깨어난 뒤 실행됩니다. 맥과 무관하게 돌리려면 GitHub Actions로 옮겨야 하며, 저장소와 Cloudflare API 토큰이 추가로 필요합니다.

배포는 `wrangler login`으로 저장된 인증을 씁니다. 별도 토큰을 파일에 넣지 않았습니다.

## 방문 통계

Cloudflare Web Analytics를 사용합니다. 사이트 토큰 `6a045972610641bd947c58d649acea85`은 페이지 소스에 노출되는 공개 값이며 비밀이 아닙니다.

비콘은 `src/postseason/App.jsx`에서 붙이며 **loopback 호스트에서는 실행되지 않습니다.** 로컬 개발·`npm run preview`·테스트 트래픽이 통계에 섞이지 않습니다.

조회는 명령 한 줄입니다. `wrangler login`으로 저장된 토큰을 읽으므로 별도 키가 필요 없습니다.

```sh
node scripts/analytics.mjs        # 최근 7일
node scripts/analytics.mjs 30     # 최근 30일
```

날짜별 조회·방문 수와 기기·브라우저·운영체제·국가·유입 경로·페이지를 출력합니다. 봇은 제외합니다. 쿠키를 쓰지 않고 개인을 식별하지 않으며, 사용자가 고른 승패나 저장한 예측은 수집되지 않습니다. 화면에는 통계를 표시하지 않습니다.

Cloudflare 대시보드에서도 Analytics & Logs → Web Analytics에서 볼 수 있습니다.

## 예측 저장·대조 데이터

`snapshot.json`의 `results`가 완료 경기 결과를 담습니다. 수집기를 다시 돌리면 그날까지의 결과가 채워지고, 저장해 둔 예측이 자동으로 채점됩니다. 실시간이 아니라 **재수집 + 재배포 시점** 기준입니다.

로그인·서버·DB는 사용하지 않습니다. 예측은 브라우저 localStorage와 공유 링크에만 담깁니다. 계정을 붙이려면 Cloudflare Workers 같은 서버 함수와 개인정보 처리 고지가 추가로 필요하며, 현재는 어느 것도 하지 않았습니다.

## 광고 연결

달력 아래·순위 아래에 독립 컴포넌트 `src/postseason/AdSlot.jsx`가 있습니다. 모바일에는 달력 하단 광고만 보입니다. 게임 선택 버튼과 분리했습니다.

가장 간단한 직접 스폰서 광고는 빌드 환경변수 2개로 연결할 수 있습니다.

```text
VITE_SPONSOR_NAME=스폰서 이름
VITE_SPONSOR_URL=https://스폰서의-실제-주소
```

설정 후 재빌드하면 광고 영역에 스폰서 링크가 나옵니다. HTTPS만 허용하고 `rel=sponsored noopener noreferrer` 적용. 현재 값은 비어 있어 광고를 송출하지 않으며, **값이 없으면 광고 자리 자체가 렌더링되지 않습니다**(자리표시 문구 없음). 직접 업로드는 로컬 `.env.local`에서 설정 후 빌드, Git 연동은 호스팅 서비스 환경변수에서 설정합니다. VITE 변수는 공개 값이며 비밀키를 넣으면 안 됩니다.

AdSense 등의 네트워크 광고 SDK는 아직 연결하지 않았습니다. 승인된 계정/슬롯, 실제 publisher ID의 ads.txt, 대상 지역에 필요한 동의 처리, 운영자 연락처 및 개인정보 고지를 준비한 뒤 AdSlot에서 연결하세요. 가짜 publisher ID나 승인되지 않은 광고 코드는 넣지 않았습니다. 승인·수익을 보장하지 않습니다.

## 공개 전 확인

- KBO 기록·일정의 재사용 및 상업적 제공 조건, 구단 상표/마스코트 권한 확인. 캐릭터는 공식 마스코트를 복제하지 않은 자체 팀 테마 그래픽.
- 고정 스냅샷 날짜·미편성 계산 방식·확률 모델 한계를 화면에 명시.
- 동률은 공동 순위, 결정전/최종 동률 규정은 미판정. 진출 확정 기능 아님.
- 운영자 연락처·도메인·정책은 실제 운영 정보로 보완. 현재 앱은 가입·분석·광고 추적 없이 로컬 저장만 사용하고 Google Fonts 요청이 있음.
- 실제 배포 주소에서 휴대폰/공유 링크/저장 차단 환경 테스트.

## 기존 3D 작업

삭제하지 않았습니다. 개발 서버의 `/legacy.html`에서 열 수 있고 관련 소스·테스트는 그대로 보존했습니다. 기본 프로덕션 빌드는 시뮬레이터만 포함하므로 지도 라이브러리는 초기 번들에 들어가지 않습니다.
