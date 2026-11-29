import { parseKeyValueLines } from "@/lib/key-value";

import type { ClusterConfig } from "./types";

export type FormSection = "tls" | "properties";

const filled = (value: string | null | undefined) => !!value?.trim();

function tlsCustomized(c: ClusterConfig): boolean {
  return !c.sslVerifyHostname || [c.sslCaLocation, c.sslCertificateLocation, c.sslKeyLocation].some(filled);
}

// Sections holding saved non-default values start open, so editing a cluster doesn't hide its settings.
export function openByDefault(cluster: ClusterConfig): FormSection[] {
  const open: FormSection[] = [];
  if (tlsCustomized(cluster)) open.push("tls");
  if (Object.keys(cluster.properties).length > 0) open.push("properties");
  return open;
}

export function tlsSummary(c: ClusterConfig): string {
  const parts = [filled(c.sslCaLocation) ? "Custom CA" : "System CAs"];
  if (filled(c.sslCertificateLocation) || filled(c.sslKeyLocation)) parts.push("client certificate");
  if (!c.sslVerifyHostname) parts.push("hostname check off");
  return parts.join(" · ");
}

export function propertiesSummary(text: string): string {
  const count = parseKeyValueLines(text).length;
  return count === 0 ? "None" : `${count} set`;
}
