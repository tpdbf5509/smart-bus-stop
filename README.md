# Bus Stop Companion

BUS STOP 앱 개발 현황 — 기획자 전달용

당신은 BUS STOP이라는 버스 정보 앱의 기획자입니다. 개발자(Claude)가 지금까지 작업한 내용을 아래에 정리했습니다. 이 내용을 검토하고, 다음 라운드에서 무엇을 우선순위로 개발할지 구체적인 요구사항 문서를 작성해 주세요.

앱 개요

이름: BUS STOP

목적: 배차·도착 시간 안내, 하차 알림, 모바일 버스카드(잔액/충전), 지역(시/도 → 시/군/구) 기반 정보 제공을 하나로 묶은 버스 정보 앱

대상 지역 예시(현재 데모 기준): 전북특별자치도 전주시

현재 산출물: React 기반 클릭 가능한 UI 프로토타입 (아티팩트 형태, 백엔드 없음)

지금까지 진행한 라운드

1차 — 화면 프로토타입 홈, 버스(노선검색/실시간버스), 카드, 알림, 마이 5개 탭 구성. 지역 선택 모달(17개 시/도 전체), 하차 알림 설정, 버스카드 충전 UI까지 클릭으로 동작하는 형태로 완성.

2차 — 아키텍처 리팩터링 (기능 추가 없이 구조만 정리)

Mock API 레이어: station, route, favorite, card, alert 네임스페이스로 분리. 실제 백엔드 연동 시 이 레이어만 교체하면 되는 구조.

전역 상태관리: Context + Reducer로 지역/즐겨찾기/카드잔액만 전역화, 나머지는 화면 로컬 상태로 유지.

공용 훅 useAsync: 로딩/성공/실패 패턴을 모든 화면에서 재사용.

재사용 컴포넌트: 로딩 스켈레톤, 오류 상태(재시도 버튼 포함), 빈 상태, 토스트, 토글, 도착시간 배지.

홈 화면을 "가장 가까운 정류장의 실시간 도착정보"가 최우선으로 보이도록 재배치.

아직 구현하지 않은 것

과거 요구사항 문서에서 받은 15개 항목 중 이번 라운드에서 다루지 않은 항목입니다.

지도 화면 (현재 위치, 주변 정류장, 버스 실시간 위치, 목적지/환승 표시, 도보 경로) — 실제 지도 SDK 연동 필요, 프로토타입 환경에서는 개념적 UI로만 가능

실시간 버스 상세 페이지 (타임라인 형태 정류장 목록, 혼잡도, 저상버스 여부, 첫차/막차)

검색 자동완성, 최근 검색, 오타 교정

도착 알림 세부 설정 (n분 전 / n정거장 전 / 진동·소리 선택)

하차 알림 실시간 카운트다운(남은 정류장 수 표시)

환승 안내 (환승 위치·거리·시간·성공 가능성)

길찾기 다중 경로 추천 (최단시간/최소환승/최소도보/최소요금)

즐겨찾기 이름 변경(집/학교/회사 등 라벨링)

알림센터 실제 알림 기록(설정이 아닌 히스토리)

카드 통계(주간/월간 이용금액), 자동충전

다크모드

접근성(큰 글씨, 색약 모드, 음성 안내, 스크린리더)

Pull to Refresh, 로딩 애니메이션, GPS 권한 요청 화면 등 세부 UX

기획자에게 요청하는 것

위 미구현 항목 중 사용자 관점에서 다음 라운드에 가장 중요한 3~5개를 골라 우선순위를 매겨 주세요.

각 항목마다 "왜 필요한지"와 "화면에 어떻게 보여야 하는지" 구체적인 예시(레이아웃/문구 포함)를 적어 주세요.

이번 프로토타입은 실제 백엔드나 지도 SDK 없이 React 아티팩트로만 동작합니다. 지도 등 외부 연동이 꼭 필요한 기능은 "개념 검증용 UI"로 표현할 것임을 감안해서 요구사항을 작성해 주세요.

한 라운드에 너무 많은 기능을 몰아넣기보다, 실제로 화면에서 검증 가능한 단위로 나눠서 요청해 주세요.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://smart-bus-stop.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/6538f1e9-94a2-4b40-acc1-0d51b634875b).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
