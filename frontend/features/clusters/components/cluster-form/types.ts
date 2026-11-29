import type { ClusterConfig } from "../../types";

export type UpdateCluster = (patch: Partial<ClusterConfig>) => void;
