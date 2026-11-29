import type { SaslMechanism, SecurityProtocol } from "../../types";

export const PROTOCOL_HINTS: Record<SecurityProtocol, string> = {
  PLAINTEXT: "No encryption and no sign-in. For local and test clusters.",
  SSL: "Encrypted with TLS. If the cluster requires it, sign in with a client certificate.",
  SASL_PLAINTEXT: "Sign in with SASL over an unencrypted connection.",
  SASL_SSL: "Encrypted with TLS and sign in with SASL. Most managed clusters use this.",
};

export const MECHANISM_HINTS: Record<SaslMechanism, string> = {
  PLAIN: "Username and password. Use with SASL_SSL, since the password travels as plain text otherwise.",
  "SCRAM-SHA-256":
    "Username and password, sent more securely than PLAIN. Pick this if your cluster's users use SCRAM-SHA-256.",
  "SCRAM-SHA-512":
    "Username and password, sent more securely than PLAIN. Pick this if your cluster's users use SCRAM-SHA-512.",
  OAUTHBEARER: "OAuth 2.0 client credentials. KUI gets a token from your identity provider and renews it.",
};
