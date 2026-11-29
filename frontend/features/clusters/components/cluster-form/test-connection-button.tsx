import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { icons } from "@/lib/icons";

interface TestConnectionButtonProps {
  pending: boolean;
  /** Brokers reached by the last successful test; null when there is none to show. */
  brokers: number | null;
  onTest: () => void;
}

export function TestConnectionButton({ pending, brokers, onTest }: TestConnectionButtonProps) {
  return (
    <Button type="button" variant="outline" disabled={pending} onClick={onTest}>
      {pending ? (
        <Spinner />
      ) : brokers !== null ? (
        <icons.success className="text-emerald-500" />
      ) : (
        <icons.testConnection />
      )}
      {brokers !== null ? `Connected · ${brokers} broker${brokers === 1 ? "" : "s"}` : "Test connection"}
    </Button>
  );
}
