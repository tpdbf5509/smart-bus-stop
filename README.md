# all ai

질문을 한 번 보내면 ChatGPT와 Claude의 답을 나란히 보여주는 웹 앱입니다.

| 기능 | 하는 일 |
|---|---|
| 비교 | 두 AI의 답을 나란히 봅니다. 각 AI는 자기 답만 기억합니다. |
| 협업 | 두 AI가 따로 답한 뒤 Claude가 하나로 정리합니다. 질문 하나에 요청이 세 번 나갑니다. |
| 보내기 | 한 AI의 답을 다른 AI에게 보내 의견을 묻습니다. |
| 프로젝트 | 대화를 프로젝트별로 나눕니다. |
| 첨부 | 이미지와 글 파일을 넣습니다. PDF는 아직 넣을 수 없습니다. |
| 검색 | Ctrl+K로 모든 대화를 찾습니다. |
| 사용량 | 직접 정한 월 예산 가운데 얼마나 썼는지 추정합니다. |

대화와 사용량은 쓰는 기기의 브라우저에만 저장됩니다. 다른 기기와 공유되지 않습니다. 같은 브라우저에서 탭을 여러 개 열면 마지막에 저장한 탭의 내용이 남습니다.

사용량은 `lib/models.ts`에 적은 요금으로 계산한 추정치입니다. ChatGPT Plus나 Claude Pro 구독의 남은 사용량은 아닙니다.

`APP_PASSWORD`가 없으면 예시 대화가 담긴 미리보기로 열립니다.

## 필요한 것

API 키 두 개가 필요합니다. ChatGPT Plus나 Claude Pro 같은 구독과는 별개이며, 쓴 만큼 요금이 나옵니다.

| 이름 | 받는 곳 |
|---|---|
| `OPENAI_API_KEY` | https://platform.openai.com/api-keys |
| `ANTHROPIC_API_KEY` | https://platform.claude.com/settings/keys |
| `APP_PASSWORD` | 직접 정합니다. 12자 이상이어야 합니다. |

키는 서버에서만 씁니다. 코드에 적거나 커밋하지 마세요.
두 서비스에서 월 사용 한도도 함께 정해 두는 것이 좋습니다. 이 앱에는 자체 사용량 제한이 없습니다.

## 실행

Node.js 22 이상이 필요합니다.

```bash
npm install
cp .env.example .env.local   # 값을 채웁니다
npm run dev
```

검사는 `npm run typecheck`, `npm test`, `npm run build`로 합니다.

## 모델 바꾸기

`lib/models.ts`에서 고칩니다. 목록의 첫 번째 모델이 기본값입니다.

Claude Opus와 Sonnet은 안전 정책으로 답을 거절하면 다른 Claude 모델이 이어서 답하도록 설정했습니다. `lib/providers.ts`의 `fallback`에서 끌 수 있습니다.
