# 「왜곡」 v2 — 웹 공포게임 레퍼런스 조사 & 적용표

2026-12-24 대개편(v2, `js/horror.js` · `?v=20261224a`)의 근거가 된 실제 무료/인디 공포게임 조사 기록.
원작의 에셋·문장·캐릭터를 복사하지 않고 **연출·게임플레이 메커니즘만** 참고했다.

## 1. 조사한 레퍼런스

| 게임 (플랫폼) | 확인한 핵심 기법 | 출처 |
|---|---|---|
| **The Exit 8** (KOTAKE CREATE, PC/PS) | 반복되는 지하 통로에서 **이상현상(anomaly)** 을 찾아 돌아가는 관찰 게임. 한 번에 최대 1개의 이상현상, 사소한 변화(눈이 생긴 포스터, 기울어진 형광등, 도어 노브)가 핵심이며 점프스케어는 절제("borderline horror", 사람을 죽이지 않음). 이상현상은 반복되지 않고, 놓치면 진행이 리셋된다. | automaton-media.com/en/news/20240214-27192/, adrianhon.substack.com/p/the-exit-8, walkthroughking.com/text/exit8.aspx |
| **NIGHTLIGHT** (GhostHostGame, HTML5/Godot) | **보지 않을 때만** 문·창문·선반 위 물건이 사라지는 집. "Look away and it changes." 낮은 조명·짙은 그레인·긴 정적, 소름 돋는 소리. | ghosthostgame.itch.io/nightlight |
| **The Hum** (Mihsa Games, HTML5) | **소리와 빛에 반응하는 괴물**(뛰면 들리고, 손전등을 켜면 더 멀리서 발견). **정신력·호흡·손전등 배터리** 관리, 형광등 웅웅거림, 절차적 3D 사운드, 데스크톱·모바일 터치 모두 지원. | mihsa-games.itch.io/the-hum |
| **Alien: Isolation** (Creative Assembly) | **사물함 은신 + 숨참기**, 문을 여닫는 소음도 적을 끈다. 괴물은 시야·소리 센서로 추적하고, 디렉터 AI가 근접 시 위협도(menace)를 올리다가 잠시 물러난다. | gamedeveloper.com/design/the-perfect-organism-the-ai-of-alien-isolation, polygon.com/2014/1/7/5283126 |
| **Amnesia: The Dark Descent** | **어둠 속에서만 완전한 은신**. 랜턴을 켜면 멀리서도 보인다. 낮은 정신력은 은신 성공률을 떨어뜨린다. | amnesia.fandom.com/wiki/Hiding |
| **Five Nights at Freddy's** | **한 줄의 자원(전력) 미터**로 모든 행동을 관리. 문 닫기·불 켜기·카메라 확인이 모두 전력을 소모해 "지금 쓸까, 아낄까"의 긴장을 만든다. | gamedeveloper.com/design/fear-complex-how-five-nights-at-freddy-s-overcomplicated-it-s-scares, popmatters.com/194818 |
| **Chilla's Art** (The Convenience Store 등) | 평범한 일상 공간의 심리 공포. **VHS 필름 노이즈·그레인**으로 홈비디오 같은 몰입감, "아무 일도 없는데 뭔가 이상하다"는 분위기 중심. | inven.co.kr/webzine/news/?news=271337, famitsu.com/news/202002/20191858.html |
| **Fears to Fathom : Home Alone** (Rayll) | 가정이라는 익숙한 공간을 위협으로 바꾸는 연출, 보이지 않는 적에 대한 **기대/불안**, 숨기(hide) 중심 생존, VHS 미학. | rayll.itch.io/fears-to-fathom, demagaga.com/2026/07/02/fears-to-fathom-home-alone-review |
| **SUBLEVEL: Harrow Annex** (itch.io HTML5) | 브라우저에서 도는 1인칭 건축 공포 — WASD/E/Shift/F(손전등) 표준 조작, "건물 자체가 불쾌함"을 주는 공간 연출. | undeadabel.itch.io/sublevel |
| **THE UNREAL** (Tenji Games, HTML5) | 모바일 브라우저까지 지원하는 1인칭 심리 공포. 방이 바뀌고 불이 사라지는 "reality-distorting" 연출, 조이스틱+터치 카메라+액션 버튼. | tenji-games.itch.io/the-unreal |

## 2. 「왜곡」에 적용한 메커니즘

| 레퍼런스 기법 | 「왜곡」 v2 구현 | 코드 |
|---|---|---|
| Exit 8 · NIGHTLIGHT: **보지 않을 때 바뀌는 이상현상** | 6개 장마다 3개씩 총 18개의 이상현상(뒤집힌 칠판/시간표/화살표, 복도 끝 그림자, 천장에 매달린 책상, 벽·달·거품 속의 눈, 떠 있는 은반지). 플레이어가 **등지고 있거나 시야 밖일 때만** 발현(거리 3m 이상·시야각 0.62rad 밖). 가까이서 바라보면 'found' → 조사(F) → 확대 모달에서 **바로잡기**(부적 +1, 전지 +35%, 왜곡도 감소). | `js/horror.js` (CH_DATA·HX.update·openExamine/fixAnomaly), `js/gl3d.js` buildAnomalies, `js/rc2d.js` HX.draw2d |
| Chilla's Art / Fears to Fathom: **VHS 왜곡·글리치** | 미해결 이상현상·위험도·공포·배터리 잔량으로 `G.warp`(0~1) 계산. 0.3 초과 시 캔버스에 RGB 색수차(drop-shadow)와 스캔라인 `#vfx-warp`, 0.62 초과 시 화면 지터(`warpJit`), 주기적 스태틱·붉은 섬광·환영 실루엣. | `css/game.css` (#vfx-warp, .warping/.warp-hi), `js/horror.js` HX.hudLight |
| The Hum: **빛에 반응하는 괴물** | 손박령 시야 반경 = 기본 × (손전등 켜짐 1.22 / 꺼짐 0.66 / 달리기 1.16 / 배터리 18% 미만 0.90). 손전등을 끄면 발각 위험은 줄지만 어둠 공포(기척·속삭임·왜곡)가 쌓인다. | `js/game.js` updateCh3 `sightR`, `js/horror.js` HX.sightMul |
| The Hum · FNAF: **손전등 배터리 자원** | 배터리 1.0 → 켜 두면 초당 0.0042 감소(약 4분), 20% 미만 깜빡임, 0이면 강제 소등·재점등 거부. 장마다 예비 배터리 3개(+50%). 체크포인트에 배터리 잔량 저장. | `js/horror.js` (HX.update·toggleFlash·pickupBattery), `js/game.js` collect/checkpoint |
| Alien: Isolation · Amnesia: **사물함 은신 + 숨참기** | 사물함 앞에서 `C`/숨기 버튼 → 사물함 틈 시야(#hideview 슬랫 마스크), 시점 좌우 ±0.65rad 제한, 손전등 자동 소등. `Shift`(버튼 숨참기) 길게 = 호흡 게이지 소모(약 4.4초), 0이면 숨이 터져 발각도 급상승. 괴물과의 거리로 위협도·발각 게이지 계산 → 가득 차면 사물함이 뜯기고 피격. | `js/horror.js` enterHide/exitHide/updateHidden, `js/game.js` hurt·updateCh3 은신 가드 |
| FNAF: **자원과 관찰의 딜레마** | 부적(퇴마) · 부적 잔량 · 배터리 · 기력 · 호흡을 한 화면의 얇은 게이지로 관리. | `index.html` gauges, `css/game.css` |
| Chilla's Art: **환경 스토리텔링 방송** | 장마다 교내 방송 3줄(확성기 차임 + 스태틱 + 자막 #subtitle)과 이상현상 속삭임 자막. 은신 중에는 자막을 띄우지 않는다. | `js/horror.js` broadcast / HX.say |
| The Exit 8: **조사 확대 모달** | 이상현상을 조사하면 그림 + 제목 + 묘사 3줄의 확대 카드(#examine)가 뜨고, 게임을 일시정지한 채 '바로잡기/눈을 돌린다'를 고른다. | `index.html` #examine, `js/horror.js` openExamine |
| The Hum / THE UNREAL: **모바일 터치** | 숨기 버튼(숨기/나오기), 은신 중에만 나타나는 숨참기(길게 누르기) 버튼. 모든 버튼 44px 이상, `touch-action:none`, `elementFromPoint` 히트테스트로 겹침 0 확인. | `index.html` #btn-hide/#btn-breath, `css/game.css` |

## 3. 접근성 · 안전장치

- 일시정지 화면에 **갑작스러운 스팅어**(stinger/jumpscare 음량 12%로 제한) · **이상현상 힌트** 토글 추가(로컬 저장).
- `prefers-reduced-motion` 환경에서는 왜곡 지터·스캔라인 애니메이션을 끈다.
- 외부 URL 없음, `alert/confirm/prompt` 없음, 개인정보·실제 학교명 없음(모두 `월야고등학교`), `AudioContext` 가드 유지.

## 4. 새로 추가한 절차 음향 (Web Audio, `js/audio.js`)

`static`(스태틱/험) · `warpSwell`(저주파 왜곡 스웰) · `knock`(멀리서 노크) · `stepFar`(먼 발소리) · `gasp`(숨 터짐) · `lockerIn`(사물함 여닫힘) · `battPick`(배터리 획득) · `paChime`(교내 방송 차임).
새 파일을 쓰지 않고 기존 `synth()` 스위치와 Data URI 폴백(`static`, `gasp`, `paChime`)만 확장했다.
