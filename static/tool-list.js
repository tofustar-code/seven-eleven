// 업무 도구의 처음 목록. 관리 화면의 업무 도구 탭에서 고치면 고친 목록을 씁니다.
export const TOOLS = [
  { id: 'studio', name: '이미지 만들기', note: '사진을 그림으로 바꾸는 명령문을 만들어 ChatGPT나 제미나이로 넘깁니다.', url: 'studio.html' },
  { id: 'travel', name: '여행포스터 만들기', note: '여행 일정을 저장해 두고, 챗지피티나 제미나이에 맡길 포스터 명령문을 만듭니다.', url: 'tools/travel-poster.html' },
  { id: 'schedule', name: '진로 일정 한 번에 넣기', note: '학사일정 파일에서 진로 행사를 골라 구글 캘린더에 넣을 파일을 만듭니다.', url: 'tools/schedule.html' },
  { id: 'event', name: '행사 점검표', note: '행사마다 준비할 일을 체크하고 A4 한 장으로 인쇄합니다.', url: 'tools/event-check.html' },
  { id: 'lessons', name: '차시별 수업 목록표', note: '수업 파일 이름에서 차시와 쪽수를 뽑아 표로 만듭니다.', url: 'tools/lessons.html' },
];
