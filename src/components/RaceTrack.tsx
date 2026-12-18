"use client";

import { laneMetas } from "@/lib/lanes";
import type { RaceUIState } from "@/lib/raceState";
import type { LaneId } from "@/lib/types";
import { LaneCard } from "./LaneCard";

interface Props {
  state: RaceUIState;
  fastModel: string;
  onOpenDiff: (laneId: LaneId) => void;
}

export function RaceTrack({ state, fastModel, onOpenDiff }: Props) {
  const metas = state.laneOrder.length
    ? state.laneOrder.map((id) => state.lanes[id]!)
    : laneMetas(fastModel);
  return (
    <section aria-label="Race track" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {metas.map((meta) => (
        <LaneCard key={meta.id} meta={meta} lane={state.lanes[meta.id]} onOpenDiff={onOpenDiff} />
      ))}
    </section>
  );
}
