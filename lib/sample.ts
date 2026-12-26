import { emptyWorkspace, type Workspace } from "./workspace";

/** API 키를 연결하기 전에 보여주는 예시입니다. 저장하지 않습니다. */
export function sampleWorkspace(): Workspace {
  const base = emptyWorkspace();
  const project = { id: "sample", name: "Four Lane RPG" };
  return {
    ...base,
    mode: "compare",
    projects: [project],
    projectId: project.id,
    chatId: "sample-chat",
    usage: {
      ...base.usage,
      cost: { chatgpt: 4.2, claude: 5.8 },
      calls: { chatgpt: 38, claude: 41 },
      tokens: { chatgpt: 210_000, claude: 184_000 },
    },
    chats: [
      {
        id: "sample-chat",
        projectId: project.id,
        title: "멀티플레이 동기화 검토",
        updatedAt: Date.now(),
        turns: [
          {
            id: "sample-turn",
            prompt: "플레이어 이동을 어떻게 동기화하면 좋을까?",
            answers: {
              chatgpt: {
                status: "done",
                model: base.models.chatgpt,
                text: `### 10Hz 스냅샷과 클라이언트 보간을 추천합니다

서버가 플레이어 상태를 1초에 10번 보냅니다. 클라이언트는 그 사이의 움직임을 이어 그립니다. 움직임이 부드럽고 대역폭도 적게 듭니다.

- **전송 주기:** 10Hz, 100ms마다 한 번
- **보간:** 연속한 두 스냅샷 사이를 부드럽게 연결
- **대역폭:** 낮고 예측하기 쉬움
- **적합성:** 구현이 쉽고 안정적`,
              },
              claude: {
                status: "done",
                model: base.models.claude,
                text: `### 상황에 따라 전송 주기를 바꾸는 방식을 추천합니다

평소에는 5Hz로 보내고, 전투처럼 움직임이 많을 때 10Hz로 올립니다. 필요한 순간에는 부드럽고, 한가할 때는 대역폭을 아낍니다.

- **기본 주기:** 5Hz, 200ms마다 한 번
- **주기 증가:** 움직임이 많으면 최대 10Hz
- **보간:** 모든 상황에서 클라이언트가 처리
- **장점:** 부드러움과 대역폭의 균형`,
              },
            },
          },
        ],
      },
    ],
  };
}
