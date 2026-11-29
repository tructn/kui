import { AccordionContent, AccordionItem } from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { icons } from "@/lib/icons";

import { tlsSummary } from "../../form-summary";
import type { ClusterConfig } from "../../types";
import { SectionTrigger } from "./section-trigger";
import { TextField } from "./text-field";
import type { UpdateCluster } from "./types";

interface TlsSectionProps {
  form: ClusterConfig;
  onChange: UpdateCluster;
}

export function TlsSection({ form, onChange }: TlsSectionProps) {
  return (
    <AccordionItem value="tls">
      <SectionTrigger title="Encryption (TLS)" summary={tlsSummary(form)} warn={!form.sslVerifyHostname} />
      <AccordionContent className="px-3 pb-3">
        <FieldGroup className="gap-4">
          <TextField
            id="cluster-ssl-ca"
            label="CA certificate"
            mono
            placeholder="/path/to/ca.pem"
            description="PEM file. Leave empty to trust the same certificate authorities as your system."
            value={form.sslCaLocation}
            onChange={(sslCaLocation) => onChange({ sslCaLocation })}
          />
          <div className="grid grid-cols-2 gap-4">
            <TextField
              id="cluster-ssl-cert"
              label="Client certificate"
              mono
              placeholder="/path/to/client.pem"
              value={form.sslCertificateLocation}
              onChange={(sslCertificateLocation) => onChange({ sslCertificateLocation })}
            />
            <TextField
              id="cluster-ssl-key"
              label="Client key"
              mono
              placeholder="/path/to/client.key"
              value={form.sslKeyLocation}
              onChange={(sslKeyLocation) => onChange({ sslKeyLocation })}
            />
          </div>
          <TextField
            id="cluster-ssl-key-password"
            label="Key password"
            type="password"
            placeholder="Only if the key is encrypted"
            description="Client certificate and key are for clusters that require mutual TLS. Leave them empty otherwise."
            value={form.sslKeyPassword}
            onChange={(sslKeyPassword) => onChange({ sslKeyPassword })}
          />
          <Field orientation="horizontal">
            <Switch
              id="cluster-ssl-verify-hostname"
              checked={form.sslVerifyHostname}
              onCheckedChange={(sslVerifyHostname) => onChange({ sslVerifyHostname })}
            />
            <FieldLabel htmlFor="cluster-ssl-verify-hostname" className="font-normal">
              Verify broker hostname
            </FieldLabel>
          </Field>
          {!form.sslVerifyHostname && (
            <Alert variant="destructive">
              <icons.warning />
              <AlertTitle>Hostname check is off</AlertTitle>
              <AlertDescription>
                Any server with a certificate from a trusted CA could pose as the broker and read your traffic. Only
                turn this off for test clusters whose certificates don't match their hostnames.
              </AlertDescription>
            </Alert>
          )}
        </FieldGroup>
      </AccordionContent>
    </AccordionItem>
  );
}
