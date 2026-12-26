# all ai

질문을 한 번 보내면 ChatGPT와 Claude의 답을 나란히 보여주는 웹 앱입니다.

- PC에서는 두 답이 옆으로 나란히 보입니다. 휴대폰에서는 위쪽 이름을 눌러 오갑니다.
- 각 AI는 자기 답만 기억하며 대화를 이어 갑니다.
- 한쪽이 실패해도 다른 쪽 답은 그대로 나옵니다. 실패한 쪽만 다시 받을 수 있습니다.
- 대화는 쓰는 기기의 브라우저에만 저장됩니다. 마지막 대화 하나만 남습니다.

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
