import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Accordion } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { formatKeyValueLines, parseKeyValueLines } from "@/lib/key-value";

import { openByDefault } from "../../form-summary";
import { useSaveCluster, useTestConnection } from "../../queries";
import {
  SECURITY_PROTOCOLS,
  usesSasl,
  usesTls,
  withoutUnusedSecurity,
  type ClusterConfig,
  type SecurityProtocol,
} from "../../types";
import { PROTOCOL_HINTS } from "./hints";
import { PropertiesSection } from "./properties-section";
import { SaslFields } from "./sasl-fields";
import { TestConnectionButton } from "./test-connection-button";
import { TextField } from "./text-field";
import { TlsSection } from "./tls-section";

interface ClusterFormProps {
  initial: ClusterConfig;
  onSaved: (cluster: ClusterConfig) => void;
}

export function ClusterForm({ initial, onSaved }: ClusterFormProps) {
  const [form, setForm] = useState(initial);
  const [propertiesText, setPropertiesText] = useState(() => formatKeyValueLines(initial.properties));
  const save = useSaveCluster();
  const test = useTestConnection();

  // A test result describes the settings it ran against, so any edit discards it.
  const update = (patch: Partial<ClusterConfig>) => {
    setForm((f) => ({ ...f, ...patch }));
    test.reset();
  };
  const updateProperties = (text: string) => {
    setPropertiesText(text);
    test.reset();
  };
  const toConfig = (): ClusterConfig =>
    withoutUnusedSecurity({ ...form, properties: Object.fromEntries(parseKeyValueLines(propertiesText)) });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    save.mutate(toConfig(), {
      onSuccess: (saved) => {
        toast.success(`Saved ${saved.name}`);
        onSaved(saved);
      },
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <FieldGroup>
        <TextField
          id="cluster-name"
          label="Name"
          required
          autoFocus
          placeholder="Local"
          value={form.name}
          onChange={(name) => update({ name })}
        />
        <TextField
          id="cluster-bootstrap"
          label="Bootstrap servers"
          required
          mono
          placeholder="broker1:9092,broker2:9092"
          value={form.bootstrapServers}
          onChange={(bootstrapServers) => update({ bootstrapServers })}
        />

        <Field>
          <FieldLabel>Security protocol</FieldLabel>
          <Select
            value={form.securityProtocol}
            onValueChange={(v) => update({ securityProtocol: v as SecurityProtocol })}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SECURITY_PROTOCOLS.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription>{PROTOCOL_HINTS[form.securityProtocol]}</FieldDescription>
        </Field>

        {usesSasl(form.securityProtocol) && <SaslFields form={form} onChange={update} />}

        <Accordion type="multiple" defaultValue={openByDefault(initial)} className="rounded-lg border">
          {usesTls(form.securityProtocol) && <TlsSection form={form} onChange={update} />}
          <PropertiesSection text={propertiesText} onChange={updateProperties} />
        </Accordion>

        {save.error && <FieldError>{save.error.message}</FieldError>}
        {test.error && <FieldError>{test.error.message}</FieldError>}
      </FieldGroup>

      <DialogFooter className="sm:justify-between">
        <TestConnectionButton
          pending={test.isPending}
          brokers={test.isSuccess ? test.data : null}
          onTest={() => test.mutate(toConfig())}
        />
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Spinner />}
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
