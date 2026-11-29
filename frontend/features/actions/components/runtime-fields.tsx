import { MAX_TIMEOUT_SECS, type DraftField } from "../draft";
import type { LambdaTarget } from "../types";
import { FormSection } from "./form-section";
import { TextInputField } from "./text-input-field";

interface RuntimeFieldsProps {
  target: LambdaTarget;
  errors: Partial<Record<DraftField, string>>;
  onChange: (patch: Partial<LambdaTarget>) => void;
}

/** How a message reaches the function: its name, endpoint and timeout. */
export function RuntimeFields({ target, errors, onChange }: RuntimeFieldsProps) {
  return (
    <FormSection title="Runtime">
      <TextInputField
        id="action-function"
        label="Function name"
        mono
        value={target.functionName}
        error={errors.functionName}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => onChange({ functionName: e.target.value.trim() })}
      />
      <TextInputField
        id="action-endpoint"
        label="Endpoint"
        mono
        value={target.endpoint}
        error={errors.endpoint}
        onChange={(e) => onChange({ endpoint: e.target.value })}
      />
      <TextInputField
        id="action-timeout"
        label="Timeout (seconds)"
        mono
        type="number"
        min={1}
        max={MAX_TIMEOUT_SECS}
        value={Number.isNaN(target.timeoutSecs) ? "" : target.timeoutSecs}
        error={errors.timeoutSecs}
        onChange={(e) => onChange({ timeoutSecs: e.target.valueAsNumber })}
      />
    </FormSection>
  );
}
