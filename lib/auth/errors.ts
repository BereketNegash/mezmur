/** Maps Supabase Auth error codes to our translation keys (namespace `auth.errors` / `common.errors`). */
export function authErrorKey(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials":
      return "auth.errors.invalidCredentials";
    case "email_not_confirmed":
      return "auth.errors.emailNotConfirmed";
    case "weak_password":
      return "auth.errors.weakPassword";
    case "same_password":
      return "auth.errors.samePassword";
    case "otp_expired":
    case "bad_jwt":
    case "flow_state_expired":
    case "flow_state_not_found":
      return "auth.errors.linkInvalid";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "common.errors.rateLimited";
    default:
      return "common.errors.generic";
  }
}
