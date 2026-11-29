import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatNumber } from "@/lib/format";

import { isRateTooHigh, MAX_RATE } from "../limits";

export const AUTO_PARTITION = "auto";

interface GenerationOptionsProps {
  partitions: number[];
  count: string;
  onCountChange: (count: string) => void;
  partition: string;
  onPartitionChange: (partition: string) => void;
  rate: string;
  onRateChange: (rate: string) => void;
}

/** How many messages to send, to which partition, and how fast. */
export function GenerationOptions({
  partitions,
  count,
  onCountChange,
  partition,
  onPartitionChange,
  rate,
  onRateChange,
}: GenerationOptionsProps) {
  const rateTooHigh = isRateTooHigh(rate);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <div className="flex items-center gap-2">
        <Label htmlFor="generate-count">Messages</Label>
        <Input
          id="generate-count"
          type="number"
          min={1}
          max={10_000_000}
          required
          className="h-8 w-28 font-mono"
          value={count}
          onChange={(e) => onCountChange(e.target.value)}
        />
      </div>
      <div className="flex items-center gap-2">
        <Label htmlFor="generate-partition">Partition</Label>
        <Select value={partition} onValueChange={onPartitionChange}>
          <SelectTrigger id="generate-partition" size="sm" className="min-w-24">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={AUTO_PARTITION}>Auto</SelectItem>
            {partitions.map((p) => (
              <SelectItem key={p} value={String(p)}>
                {p}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex items-center gap-2">
        <Label htmlFor="generate-rate">Rate</Label>
        <InputGroup className="h-8 w-32">
          <InputGroupInput
            id="generate-rate"
            type="number"
            min={1}
            max={MAX_RATE}
            className="font-mono"
            value={rate}
            aria-invalid={rateTooHigh}
            aria-describedby={rateTooHigh ? "generate-rate-error" : undefined}
            onChange={(e) => onRateChange(e.target.value)}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupText>/s</InputGroupText>
          </InputGroupAddon>
        </InputGroup>
        {rateTooHigh && (
          <p id="generate-rate-error" role="alert" className="text-xs text-destructive">
            Max {formatNumber(MAX_RATE)}/s
          </p>
        )}
      </div>
    </div>
  );
}
