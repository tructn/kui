import { useMemo } from "react";

import { useMessageSample } from "../queries";
import { buildCatalog, type FieldCatalog } from "./catalog";

/** The fields of a topic's newest messages, learned from a sample read once `enabled`. */
export function useTopicFields(clusterId: string, topic: string, enabled = true) {
  const sample = useMessageSample(clusterId, topic, enabled);
  // Building walks every sampled payload, so it runs once per sample, not per render.
  const catalog: FieldCatalog = useMemo(() => buildCatalog(sample.data?.messages ?? []), [sample.data]);
  return { catalog, sample };
}
