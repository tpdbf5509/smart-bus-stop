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
  type Effort,
  type Efforts,
  type Provider,
} from "@/lib/models";
import { Menu } from "./Menu";

/** 모델과 그 모델의 노력을 고르는 창입니다. 노력은 모델마다 따로 기억합니다. */
export function ModelMenu({
  provider,
  model,
  efforts,
  onModel,
  onEffort,
}: {
  provider: Provider;
  model: string;
  efforts: Efforts;
  onModel: (id: string) => void;
  onEffort: (model: string, effort: Effort) => void;
}) {
  const effort = effortOf(provider, model, efforts);
  return (
    <Menu
      name={`${PROVIDER_NAME[provider]} 모델과 노력`}
      label={`${modelLabel(provider, model)} · ${EFFORT_LABEL[effort]}`}
      placement="above"
      width={360}
      quiet
      arrow
    >
      {() => (
        <div className="model-menu">
          <RadioList label={`${PROVIDER_NAME[provider]} 모델`} value={model} onChange={onModel}>
            {MODELS[provider].map((m) => (
              <RadioListItem
                key={m.id}
                value={m.id}
                label={m.label}
                endContent={
                  <span className="note">
                    {EFFORT_LABEL[effortOf(provider, m.id, efforts)]}
                  </span>
                }
              />
            ))}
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
