# 구단 로고 넣는 곳 (비어 있어도 정상 동작)

이 폴더는 **비어 있는 상태가 기본값**입니다. 파일이 없으면 자체 제작 캐릭터가 그대로 표시됩니다.

## 넣는 방법

각 구단에서 사용 허가를 받은 로고 파일을 아래 이름 그대로 저장하면,
해당 구단만 캐릭터 대신 로고로 바뀝니다. 10팀을 한꺼번에 넣지 않아도 됩니다.

```
src/postseason/logos/KT.svg
src/postseason/logos/삼성.svg
src/postseason/logos/LG.svg
src/postseason/logos/KIA.svg
src/postseason/logos/두산.svg
src/postseason/logos/NC.svg
src/postseason/logos/한화.svg
src/postseason/logos/SSG.svg
src/postseason/logos/롯데.svg
src/postseason/logos/키움.svg
```

- 파일명은 `snapshot.json`의 팀 ID와 정확히 같아야 합니다.
- 확장자는 `.svg`, `.png`, `.webp`를 지원합니다. 정사각형에 가까운 비율을 권장합니다.
- 넣은 뒤 개발 서버 재시작 또는 `npm run build`가 필요합니다.
- 로고가 하나라도 들어가면 화면 하단 문구가 "구단 엠블럼은 각 구단의 상표"로 자동 변경됩니다.

## 넣기 전에 반드시 확인

구단 로고는 각 구단과 KBO의 **등록 상표**입니다. 광고를 게재하는 사이트에서
무단으로 사용하면 상업적 이용으로 간주되어 중단 요청을 받을 수 있습니다.
각 구단 홍보팀/마케팅팀의 서면 사용 허가를 받은 뒤에 파일을 넣으세요.
허가 없이 인터넷에서 내려받은 로고 파일은 넣지 마세요.
