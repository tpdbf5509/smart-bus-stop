# all ai

질문을 한 번 보내면 ChatGPT와 Claude의 답을 나란히 보여주는 웹 앱입니다.

| 기능 | 하는 일 |
|---|---|
| 비교 | 두 AI의 답을 나란히 봅니다. 각 AI는 자기 답만 기억합니다. |
| 협업 | ChatGPT가 초안을 쓰고, Claude가 검토하고, ChatGPT가 최종안을 씁니다. 질문 하나에 ChatGPT를 두 번, Claude를 한 번 부릅니다. |
| 보내기 | 한 AI의 답을 다른 AI에게 보내 의견을 묻습니다. |
| 프로젝트 | 대화를 프로젝트별로 나눕니다. |
| 첨부 | 이미지와 글 파일을 넣습니다. PDF는 아직 넣을 수 없습니다. |
| 검색 | Ctrl+K로 모든 대화를 찾습니다. |
| 사용량 | 이 앱에서 이번 달에 AI별로 몇 번, 몇 토큰을 썼는지 셉니다. 남은 한도는 각 서비스 화면에서 확인합니다. |
| 작업 | 응답 중, 다른 AI 검토 중, 내 확인 필요로 나눠 보여줍니다. |

대화와 사용량은 쓰는 기기의 브라우저에만 저장됩니다. 다른 기기와 공유되지 않습니다. 같은 브라우저에서 탭을 여러 개 열면 마지막에 저장한 탭의 내용이 남습니다.

API 키로 쓸 때 사용량은 `lib/models.ts`에 적은 요금으로 계산한 추정치입니다. 구독으로 쓸 때는 각 서비스의 한도 화면으로 가는 링크가 나옵니다.

`APP_PASSWORD`가 없으면 예시 대화가 담긴 미리보기로 열립니다.

## 내 컴퓨터에서 구독으로 쓰기

API 키 없이 ChatGPT와 Claude 유료 구독으로 씁니다. 이 컴퓨터에 설치한 공식 Codex와 Claude Code를 앱이 불러 답을 받습니다.

1. [Node.js](https://nodejs.org) LTS 버전을 설치합니다.
2. `npm run pack`으로 만든 `all-ai.zip`의 압축을 풉니다.
3. 폴더에서 명령 프롬프트를 열고 `node scripts/local.mjs`를 실행합니다.
4. Codex나 Claude Code가 없으면 설치할지 묻습니다. Enter를 누르면 공식 패키지를 설치합니다.
5. 처음 한 번은 열리는 브라우저에서 각 구독 계정으로 로그인합니다. 다시 로그인하려면 `--login`을 붙여 켭니다.

쓰는 동안 검은 창을 닫지 마세요. 이 방법으로 켜면 비밀번호를 묻지 않고, 이 컴퓨터에서만 열립니다.

알아 둘 점은 다음과 같습니다.

- 본인 구독을 본인 컴퓨터에서 쓰는 용도입니다. 다른 사람에게 서비스로 열거나 계정을 함께 쓰지 마세요. 그런 용도에는 API 키를 써야 합니다. 기준은 [Claude Code 이용 안내](https://code.claude.com/docs/en/legal-and-compliance)와 OpenAI 이용약관에서 확인하세요.
- 질문은 Claude Code와 Codex의 구독 한도에서 빠집니다. 협업은 질문 하나에 ChatGPT 두 번, Claude 한 번입니다.
- 앱은 로그인 정보를 읽거나 저장하지 않습니다. 로그인은 공식 도구가 직접 합니다.
- 두 도구의 파일 수정과 명령 실행 기능은 끄고 채팅 답만 받습니다.
- ChatGPT의 답은 글자 단위로 나오지 않고 다 쓴 뒤 한 번에 나옵니다.
- 컴퓨터에 API 키 환경 변수가 있어도 두 도구에 넘기지 않습니다.

## 코드 고치기

`npm install` 뒤에 `npm run local -- --dev`를 실행합니다. 코드를 저장하면 열려 있는 화면에 바로 반영됩니다.

## API 키로 쓰기

`npm run local -- --api`로 켜면 구독 대신 API 키를 씁니다. 구독과 별개로 쓴 만큼 요금이 나옵니다. 하나만 있으면 그 AI만 답합니다.

| 이름 | 받는 곳 |
|---|---|
| `OPENAI_API_KEY` | https://platform.openai.com/api-keys |
| `ANTHROPIC_API_KEY` | https://platform.claude.com/settings/keys |
| `APP_PASSWORD` | 인터넷에 올릴 때만 필요합니다. 12자 이상으로 직접 정합니다. |

키는 이 폴더의 `.env.local`에만 저장되고 서버에서만 씁니다. 코드에 적거나 커밋하지 마세요.
키를 바꾸려면 `.env.local` 파일을 지우고 다시 실행합니다.
두 서비스에서 월 사용 한도도 함께 정해 두는 것이 좋습니다. 이 앱에는 자체 사용량 제한이 없습니다.

## 인터넷에 올려 쓰기

Vercel에서 이 저장소를 가져오고 위 표의 환경 변수 세 개를 넣습니다. 구독으로는 인터넷에 올려 쓸 수 없습니다.

## AI에게 코드 맡기기

Claude Code에서 이 폴더를 열면 [ponytail](https://github.com/DietrichGebert/ponytail) 규칙이 함께 켜집니다. 필요한 만큼만 고치되 검증과 보안은 줄이지 않게 하는 규칙입니다. `/ponytail-review`는 바뀐 코드를, `/ponytail-audit`은 전체 코드를 점검합니다. `.claude/skills`에 5.4.0의 글 파일만 넣었고(MIT, 커밋 `c018488`), 훅과 작업 기록 기능은 뺐습니다. 앱이 하는 답에는 영향이 없습니다.

## 검사

검사는 `npm run typecheck`, `npm test`, `npm run build`로 합니다.

## 모델 바꾸기

`lib/models.ts`에서 고칩니다. 목록의 첫 번째 모델이 기본값입니다.

Claude Opus와 Sonnet은 안전 정책으로 답을 거절하면 다른 Claude 모델이 이어서 답하도록 설정했습니다. `lib/providers.ts`의 `fallback`에서 끌 수 있습니다.
