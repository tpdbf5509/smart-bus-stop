# 전주시 실제 버스 데이터 연동 계획

## 목표
Mock 데이터를 공공데이터포털의 실제 전주시 버스 데이터로 교체한다.

## 선택 방향
- **TAGO(국토교통부) 버스정보 OpenAPI**를 우선 사용한다. JSON 응답을 지원하고 전국 표준이라 도시코드만 바꾸면 다른 지역으로 확장하기 쉽다.
- 전주시 전용 XML API는 TAGO로 커버되지 않는 필드(예: 저상버스 상세, 운행시각표)가 필요할 경우 2차 후보로 둔다.

## 1단계: 백엔드 인프라 준비
- Lovable Cloud를 활성화한다.
- Supabase 데이터베이스에 정적 데이터를 캐싱할 테이블을 생성한다.
  - `public.routes` (노선 기본 정보)
  - `public.stations` (정류장 기본 정보 및 좌표)
  - `public.route_stops` (노선별 정류장 순서)
  - `public.route_cache_meta` (캐싱 버전/갱신 시각)
- 각 테이블에 필요한 GRANT와 RLS 정책을 추가한다.

## 2단계: API 키 보관
- `PUBLIC_DATA_API_KEY`라는 이름으로 공공데이터포털 인증키를 프로젝트 secrets에 저장한다.
- 서버 함수에서 `process.env['PUBLIC_DATA_API_KEY']`로만 읽고, 클라이언트에는 노출하지 않는다.

## 3단계: 서버 함수 구현
`src/lib/bus.functions.ts`를 생성하고 아래 서버 함수를 만든다.

### 정적 데이터 동기화
- `syncRoutes()`: TAGO `getRouteInfoIemList` / `getRouteNoList`를 호출해 전주시 노선 목록을 받아 `routes` 테이블에 저장.
- `syncStations()`: TAGO `getSttnNoList` / `getSttnInfoList`를 호출해 전주시 정류장 목록을 받아 `stations` 테이블에 저장.
- `syncRouteStops(routeId)`: TAGO `getRouteAcctoThrghSttnList`를 호출해 각 노선의 경유 정류장 순서를 `route_stops`에 저장.
- 동기화는 개발/운영 초기 1회 수동 실행, 이후는 매일 새벽 3시에 스케줄러나 서버 함수로 재갱신.

### 실시간 데이터 조회
- `getStationArrivals(stationId)`: TAGO `getSttnAcctoArvlPrearngeInfoList`를 호출해 정류장 도착 정보를 반환.
- `getRouteVehicles(routeId)`: TAGO `getRouteAcctoBusLcList`를 호출해 노선별 버스 위치를 반환.
- `getRouteDetail(routeId)`: `routes` + `route_stops` + `stations`를 조인해 상세 타임라인 정보를 반환.

## 4단계: 데이터 매핑
- TAGO 응답 필드를 현재 `BusRoute`, `Station`, `Arrival`, `Vehicle` 타입에 맞게 변환한다.
  - `Station.id` <- `nodeId`
  - `Station.name` <- `nodenm`
  - `Station.district` <- `cityCode` + `gpslati`/`gpslong`을 기반으로 한 구역 매핑(또는 TAGO `adminNm`)
  - `Route.no` <- `routeno`
  - `Arrival.minutes` <- `arrtime / 60`
  - `Arrival.stopsAway` <- `arrprevstationcnt`
  - `Vehicle.lowFloor` <- `vehicletp === '저상버스'`

## 5단계: 클라이언트 교체
- `src/lib/mock/api.ts`의 `stationApi`, `routeApi` 메서드들을 4단계에서 만든 서버 함수를 호출하도록 교체한다.
- `favoriteApi`, `cardApi`, `alertApi`는 아직 실제 데이터가 없으므로 Mock을 유지하되, 향후 확장을 위해 `*.server.ts`로 분리할 위치를 마련한다.
- 홈, 노선 상세, 검색 등에서 사용하는 데이터 페칭 로직은 TanStack Query의 `queryOptions` + `useSuspenseQuery` 패턴을 유지한다.

## 6단계: 에러 처리 및 폴백
- 공공데이터 API 장애 시 사용자에게 "실시간 정보를 불러오지 못했습니다" 메시지를 표시하고, 30초 후 자동 재시도한다.
- 정적 데이터 동기화 실패 시 관리자 알림(로그)을 남긴다.

## 7단계: 검증
- Playwright로 다음 시나리오를 확인한다.
  1. 홈 화면에서 실제 전주시 정류장 이름이 노출되는지.
  2. 노선 상세에서 실제 노선 번호와 정류장 순서가 표시되는지.
  3. 도착 정보가 30초 이내로 갱신되는지.
  4. 네트워크 탭에서 `serviceKey`가 노출되지 않는지(서버 함수를 통해 호출되는지).

## 완료 기준
- Mock 노선/정류장 데이터가 전주시 실제 데이터로 대체된다.
- 사용자가 홈과 상세 페이지에서 실시간 도착/위치 정보를 볼 수 있다.
- API 키는 서버에서만 관리되며 클라이언트에 노출되지 않는다.
