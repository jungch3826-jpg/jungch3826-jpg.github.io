# 깨비불 뺏기

휴대폰 카메라로 친구를 겨눠 물총을 쏘는 AR 게임. 정적 파일만으로 동작한다.

- `game.js` 규칙과 화면, `net.js` 휴대폰끼리 연결(PeerJS 공개 중계 서버), `eye.js` 사람 찾기와 옷 색 비교, `tags.js` 종이 부적 인식
- 카메라 영상은 기기 밖으로 보내지 않는다. `index.html`의 보안 규칙이 게임 서버와 중계 서버 외의 통신을 막는다.
- `vendor/`: MediaPipe Tasks Vision(Apache-2.0), EfficientDet-Lite0 모델(Google), PeerJS(MIT), qrcode-generator(MIT)
