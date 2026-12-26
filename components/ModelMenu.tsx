"use client";

import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import {
  EFFORT_LABEL,
  effortOf,
  EFFORTS,
  modelLabel,
  MODELS,
  PROVIDER_NAME,
  providerOf,
  type Effort,
  type Efforts,
  type Provider,
} from "@/lib/models";
import { Menu } from "./Menu";
import { ProviderIcon } from "./ProviderIcon";

/** 모델과 그 모델의 노력을 고르는 창입니다. 노력은 모델마다 따로 기억합니다. */
export function ModelMenu({
  providers,
  icon,
  role,
  model,
  efforts,
  onModel,
  onEffort,
}: {
  /** 고를 수 있는 AI입니다. */
  providers: Provider[];
  /** 버튼에 회사 표시를 보여 줍니다. */
  icon?: boolean;
  /** 이 모델이 맡는 일입니다. */
  role?: string;
  model: string;
  efforts: Efforts;
  onModel: (id: string) => void;
  onEffort: (model: string, effort: Effort) => void;
}) {
  const provider = providerOf(model);
  const title = `${role ?? PROVIDER_NAME[provider]} 모델`;
  const effort = effortOf(provider, model, efforts);
  return (
    <Menu
      name={`${title}과 노력`}
      icon={(role || icon) && <ProviderIcon provider={provider} size={18} />}
      label={`${modelLabel(provider, model)} · ${EFFORT_LABEL[effort]}`}
      placement="above"
      width={360}
      quiet={!role}
      arrow
    >
      {() => (
        <div className="model-menu">
          <RadioList label={title} value={model} onChange={onModel}>
            {providers.flatMap((p) =>
              MODELS[p].map((m) => (
                <RadioListItem
                  key={m.id}
                  value={m.id}
                  label={m.label}
                  endContent={
                    <span className="note">{EFFORT_LABEL[effortOf(p, m.id, efforts)]}</span>
                  }
                />
              )),
            )}
          </RadioList>
          <div>
            <p>{modelLabel(provider, model)}의 노력</p>
            <SegmentedControl
              label="노력"
              value={effort}
              onChange={(next) => onEffort(model, next as Effort)}
            >
              {EFFORTS.map((e) => (
                <SegmentedControlItem key={e} value={e} label={EFFORT_LABEL[e]} />
              ))}
            </SegmentedControl>
          </div>
          <p className="note">높일수록 깊이 생각하고, 시간과 토큰을 더 씁니다.</p>
        </div>
      )}
    </Menu>
  );
}
