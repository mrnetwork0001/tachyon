import { Workbench } from "@/components/Workbench";
import { describeEscalation } from "@/lib/escalation";
import { getFireworksConfig } from "@/lib/fireworks";
import { laneModelsFromEnv } from "@/lib/lanes";
import { SCENARIOS } from "@/lib/scenarios";

// Reads API-key presence at request time so the setup banner reflects .env.local.
export const dynamic = "force-dynamic";

export const metadata = { title: "Tachyon — Race Track" };

export default function Page() {
  const fw = getFireworksConfig();
  return (
    <Workbench
      scenarios={SCENARIOS}
      config={{
        fireworksConfigured: fw.configured,
        fastModel: fw.fastModel,
        escalation: describeEscalation(),
        laneModels: laneModelsFromEnv(process.env),
      }}
    />
  );
}
