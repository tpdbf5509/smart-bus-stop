export type Congestion = "easy" | "normal" | "busy";

export type BusRoute = {
  id: string;
  no: string;
  type: "간선" | "지선" | "좌석" | "마을";
  headsign: string;
  first: string;
  last: string;
  interval: string;
  stops: string[];
};

export type Vehicle = {
  plate: string;
  index: number;
  congestion: Congestion;
  lowFloor: boolean;
};

export type Station = {
  id: string;
  name: string;
  district: string;
  arsId: string;
  distance: number;
  direction: string;
  routeIds: string[];
};

export const REGIONS: Record<string, string[]> = {
  "전북특별자치도": ["전주시", "군산시", "익산시", "정읍시", "남원시", "김제시", "완주군"],
  "서울특별시": ["종로구", "중구", "강남구", "마포구", "성동구", "노원구"],
  "부산광역시": ["중구", "해운대구", "부산진구", "사하구", "동래구"],
  "대구광역시": ["중구", "수성구", "달서구", "북구"],
  "인천광역시": ["중구", "남동구", "부평구", "연수구"],
  "광주광역시": ["동구", "서구", "북구", "광산구"],
  "대전광역시": ["중구", "서구", "유성구", "대덕구"],
  "울산광역시": ["남구", "중구", "동구", "울주군"],
  "세종특별자치시": ["세종시"],
  "경기도": ["수원시", "성남시", "고양시", "용인시", "화성시"],
  "강원특별자치도": ["춘천시", "원주시", "강릉시", "속초시"],
  "충청북도": ["청주시", "충주시", "제천시"],
  "충청남도": ["천안시", "아산시", "공주시", "서산시"],
  "전라남도": ["목포시", "여수시", "순천시", "광양시"],
  "경상북도": ["포항시", "경주시", "구미시", "안동시"],
  "경상남도": ["창원시", "진주시", "김해시", "양산시"],
  "제주특별자치도": ["제주시", "서귀포시"],
};

const TRUNK = [
  "전주역",
  "대건고등학교",
  "종합경기장",
  "덕진공원",
  "전북대학교병원(중앙)",
  "객사",
  "풍남문",
  "한옥마을",
  "전주남부시장",
  "완산구청",
];

export const ROUTES: BusRoute[] = [
  {
    id: "r119",
    no: "119",
    type: "간선",
    headsign: "전주역 ↔ 완산구청",
    first: "05:20",
    last: "22:40",
    interval: "12~15분",
    stops: TRUNK,
  },
  {
    id: "r270",
    no: "270",
    type: "간선",
    headsign: "송천동 ↔ 효자동",
    first: "05:30",
    last: "22:50",
    interval: "10~13분",
    stops: [
      "송천동차고지",
      "에코시티",
      "종합경기장",
      "덕진공원",
      "전북대학교병원(중앙)",
      "전주시청",
      "서부신시가지",
      "효자동주민센터",
    ],
  },
  {
    id: "r385",
    no: "385",
    type: "지선",
    headsign: "혁신도시 ↔ 한옥마을",
    first: "06:00",
    last: "22:10",
    interval: "18~22분",
    stops: [
      "혁신도시환승센터",
      "전북도청",
      "서부신시가지",
      "객사",
      "풍남문",
      "한옥마을",
    ],
  },
  {
    id: "r5000",
    no: "5000",
    type: "좌석",
    headsign: "전주 ↔ 군산 광역",
    first: "05:40",
    last: "21:30",
    interval: "25~30분",
    stops: ["전주고속버스터미널", "전주역", "삼례터미널", "익산역", "군산시외버스터미널"],
  },
  {
    id: "r61",
    no: "61",
    type: "마을",
    headsign: "인후동 순환",
    first: "06:10",
    last: "21:50",
    interval: "20~24분",
    stops: ["인후동차고지", "아중리", "대건고등학교", "종합경기장", "인후동차고지"],
  },
];

export const STATIONS: Station[] = [
  {
    id: "s101",
    name: "종합경기장",
    district: "전주시 덕진구",
    arsId: "31-142",
    distance: 120,
    direction: "덕진공원 방면",
    routeIds: ["r119", "r270", "r61"],
  },
  {
    id: "s102",
    name: "전북대학교병원(중앙)",
    district: "전주시 덕진구",
    arsId: "31-208",
    distance: 410,
    direction: "객사 방면",
    routeIds: ["r119", "r270"],
  },
  {
    id: "s103",
    name: "객사",
    district: "전주시 완산구",
    arsId: "32-011",
    distance: 860,
    direction: "풍남문 방면",
    routeIds: ["r119", "r385"],
  },
  {
    id: "s104",
    name: "전주역",
    district: "전주시 덕진구",
    arsId: "31-001",
    distance: 1500,
    direction: "기점",
    routeIds: ["r119", "r5000"],
  },
  {
    id: "s105",
    name: "서부신시가지",
    district: "전주시 완산구",
    arsId: "32-140",
    distance: 2300,
    direction: "효자동 방면",
    routeIds: ["r270", "r385"],
  },
  {
    id: "s106",
    name: "한옥마을",
    district: "전주시 완산구",
    arsId: "32-220",
    distance: 3100,
    direction: "회차",
    routeIds: ["r385"],
  },
];

export const POPULAR = ["전주역", "고속버스터미널", "객사", "한옥마을", "종합경기장"];

export const CONGESTION_LABEL: Record<Congestion, string> = {
  easy: "여유",
  normal: "보통",
  busy: "혼잡",
};

export function routeById(id: string) {
  return ROUTES.find((r) => r.id === id);
}

export function stationById(id: string) {
  return STATIONS.find((s) => s.id === id);
}