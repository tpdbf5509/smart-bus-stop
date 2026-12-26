import { Aperture, Asterisk } from "lucide-react";
import type { Provider } from "@/lib/models";

export function ProviderIcon({ provider, size = 20 }: { provider: Provider; size?: number }) {
  const Icon = provider === "chatgpt" ? Aperture : Asterisk;
  return <Icon className={`icon-${provider}`} size={size} aria-hidden />;
}
