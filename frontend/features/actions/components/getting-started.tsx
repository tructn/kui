import type { AvailableDestination } from "../destinations";
import { DestinationCatalog } from "./destination-catalog";
import { ImportActionsButton } from "./share-buttons";

interface GettingStartedProps {
  clusterId: string;
  onSelect: (destination: AvailableDestination) => void;
}

/** What an empty Actions page shows: where a message can go, or actions a teammate shared. */
export function GettingStarted({ clusterId, onSelect }: GettingStartedProps) {
  return (
    <div className="page-enter mx-auto flex w-full max-w-3xl flex-col gap-6 py-10">
      <div className="flex flex-col items-center gap-1.5 text-center">
        <h2 className="text-lg font-semibold">Run your local code on every Kafka message</h2>
        <p className="text-sm text-muted-foreground">
          Pick where each new message on a topic should go, or import actions a teammate shared.
        </p>
        <div className="pt-2">
          <ImportActionsButton clusterId={clusterId} />
        </div>
      </div>
      <DestinationCatalog onSelect={onSelect} />
    </div>
  );
}
