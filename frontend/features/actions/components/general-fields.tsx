import { SearchableSelect } from "@/components/searchable-select";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { useTopics } from "@/features/topics";

import type { DraftField } from "../draft";
import type { Action } from "../types";
import { FormSection } from "./form-section";
import { TextInputField } from "./text-input-field";

interface GeneralFieldsProps {
  clusterId: string;
  draft: Action;
  /** A saved Action has a real name to show; a new one shows the suggested name as a placeholder. */
  fallbackName: string | undefined;
  errors: Partial<Record<DraftField, string>>;
  autoFocus: boolean;
  onNameChange: (name: string) => void;
  onTopicChange: (topic: string) => void;
}

/** The Action's name and the topic it reads. */
export function GeneralFields({
  clusterId,
  draft,
  fallbackName,
  errors,
  autoFocus,
  onNameChange,
  onTopicChange,
}: GeneralFieldsProps) {
  const topics = useTopics(clusterId);
  const topicNames = (topics.data ?? [])
    .filter((t) => !t.internal)
    .map((t) => t.name)
    .sort();

  return (
    <FormSection title="General">
      <TextInputField
        id="action-name"
        label="Action name"
        value={draft.name}
        placeholder={fallbackName}
        error={errors.name}
        autoFocus={autoFocus}
        onChange={(e) => onNameChange(e.target.value)}
      />
      <Field data-invalid={errors.topic != null || undefined}>
        <FieldLabel htmlFor="action-topic">Source topic</FieldLabel>
        <SearchableSelect
          id="action-topic"
          className="font-mono"
          value={draft.source.topic}
          options={topicNames}
          onChange={onTopicChange}
          placeholder={topics.isPending ? "Loading topics…" : "Choose a topic"}
          searchLabel="Search topics"
          emptyText={topics.isPending ? "Loading topics…" : "No matching topics."}
          invalid={errors.topic != null}
        />
        {errors.topic && <FieldError>{errors.topic}</FieldError>}
      </Field>
    </FormSection>
  );
}
