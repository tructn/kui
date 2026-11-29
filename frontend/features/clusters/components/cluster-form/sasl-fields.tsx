import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Field, FieldDescription, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { icons } from "@/lib/icons";

import { SASL_MECHANISMS, type ClusterConfig, type SaslMechanism } from "../../types";
import { MECHANISM_HINTS } from "./hints";
import { TextField } from "./text-field";
import type { UpdateCluster } from "./types";

// The Windows build has no libcurl, which librdkafka needs to fetch OAuth tokens.
const OAUTH_SUPPORTED = !navigator.userAgent.includes("Windows");

interface SaslFieldsProps {
  form: ClusterConfig;
  onChange: UpdateCluster;
}

export function SaslFields({ form, onChange }: SaslFieldsProps) {
  const mechanism = form.saslMechanism ?? "PLAIN";

  return (
    <FieldSet>
      <FieldLegend variant="label">Sign-in (SASL)</FieldLegend>
      <Field>
        <FieldLabel>Mechanism</FieldLabel>
        <Select value={mechanism} onValueChange={(v) => onChange({ saslMechanism: v as SaslMechanism })}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SASL_MECHANISMS.map((m) => (
              <SelectItem key={m} value={m} disabled={m === "OAUTHBEARER" && !OAUTH_SUPPORTED}>
                {m}
                {m === "OAUTHBEARER" && !OAUTH_SUPPORTED && " (not available on Windows yet)"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldDescription>{MECHANISM_HINTS[mechanism]}</FieldDescription>
      </Field>
      {mechanism === "PLAIN" && form.securityProtocol === "SASL_PLAINTEXT" && (
        <Alert variant="destructive">
          <icons.warning />
          <AlertTitle>The password will be sent unencrypted</AlertTitle>
          <AlertDescription>
            PLAIN over SASL_PLAINTEXT lets anyone on the network read it. Use SASL_SSL, or SCRAM if the cluster supports
            it.
          </AlertDescription>
        </Alert>
      )}
      {mechanism === "OAUTHBEARER" ? (
        <OAuthFields form={form} onChange={onChange} />
      ) : (
        <PasswordFields form={form} onChange={onChange} />
      )}
    </FieldSet>
  );
}

function OAuthFields({ form, onChange }: SaslFieldsProps) {
  return (
    <>
      <TextField
        id="cluster-oauth-endpoint"
        label="Token endpoint URL"
        required
        placeholder="https://login.example.com/oauth2/token"
        value={form.oauthTokenEndpoint}
        onChange={(oauthTokenEndpoint) => onChange({ oauthTokenEndpoint })}
      />
      <div className="grid grid-cols-2 gap-4">
        <TextField
          id="cluster-oauth-client-id"
          label="Client ID"
          required
          value={form.oauthClientId}
          onChange={(oauthClientId) => onChange({ oauthClientId })}
        />
        <TextField
          id="cluster-oauth-client-secret"
          label="Client secret"
          type="password"
          required
          value={form.oauthClientSecret}
          onChange={(oauthClientSecret) => onChange({ oauthClientSecret })}
        />
      </div>
      <TextField
        id="cluster-oauth-scope"
        label="Scope"
        placeholder="Optional"
        value={form.oauthScope}
        onChange={(oauthScope) => onChange({ oauthScope })}
      />
    </>
  );
}

function PasswordFields({ form, onChange }: SaslFieldsProps) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <TextField
        id="cluster-username"
        label="Username"
        value={form.saslUsername}
        onChange={(saslUsername) => onChange({ saslUsername })}
      />
      <TextField
        id="cluster-password"
        label="Password"
        type="password"
        value={form.saslPassword}
        onChange={(saslPassword) => onChange({ saslPassword })}
      />
    </div>
  );
}
