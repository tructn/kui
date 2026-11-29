import { AccordionContent, AccordionItem } from "@/components/ui/accordion";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

import { propertiesSummary } from "../../form-summary";
import { SectionTrigger } from "./section-trigger";

interface PropertiesSectionProps {
  text: string;
  onChange: (text: string) => void;
}

export function PropertiesSection({ text, onChange }: PropertiesSectionProps) {
  return (
    <AccordionItem value="properties">
      <SectionTrigger title="Advanced properties" summary={propertiesSummary(text)} />
      <AccordionContent className="px-3 pb-3">
        <Field>
          <FieldLabel htmlFor="cluster-properties" className="sr-only">
            Advanced properties
          </FieldLabel>
          <Textarea
            id="cluster-properties"
            className="min-h-20 font-mono text-code"
            placeholder={"client.id=kui\nrequest.timeout.ms=30000"}
            value={text}
            onChange={(e) => onChange(e.target.value)}
          />
          <FieldDescription>
            librdkafka settings, one key=value per line. Known secret keys go to the system keychain; a misspelled one
            is stored as a plain setting. Plugin, interceptor and command settings are refused.
          </FieldDescription>
        </Field>
      </AccordionContent>
    </AccordionItem>
  );
}
