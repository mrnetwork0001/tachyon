import { NextResponse } from "next/server";
import { describeEscalation } from "@/lib/escalation";
import { getFireworksConfig } from "@/lib/fireworks";
import { SCENARIOS } from "@/lib/scenarios";
import type { ScenariosResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  const fw = getFireworksConfig();
  const body: ScenariosResponse = {
    scenarios: SCENARIOS,
    config: {
      fireworksConfigured: fw.configured,
      fastModel: fw.fastModel,
      escalation: describeEscalation(),
    },
  };
  return NextResponse.json(body);
}
