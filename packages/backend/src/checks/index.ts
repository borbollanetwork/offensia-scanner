import cachePoisoning from "./cache-poisoning";
import contentDiscovery from "./content-discovery";
import cookieHttponlyFlag from "./cookie-httponly-flag";
import cookieSecureFlag from "./cookie-secure-flag";
import cspEvaluation from "./csp-evaluation";
import directoryListing from "./directory-listing";
import emailHeaderInjection from "./email-header-injection";
import excessiveDataExposure from "./excessive-data-exposure";
import formLinkAttack from "./form-link-attack";
import graphqlFieldSuggestion from "./graphql-field-suggestion";
import mixedContent from "./mixed-content";
import secretsDisclosure from "./secrets-disclosure";
import sensitiveDataInUrl from "./sensitive-data-in-url";
import sensitiveDiscoverer from "./sensitive-discoverer";
import serializedDataMarker from "./serialized-data-marker";
import javaDeserWatch from "./java-deser-watch";
import java4shellExposure from "./java4shell-exposure";
import sqliBooleanBlind from "./sqli-boolean-blind";
import ssiInjection from "./ssi-injection";
import subdomainTakeoverDns from "./subdomain-takeover-dns";
import unauthApiAccess from "./unauth-api-access";
import xpathInjection from "./xpath-injection";
import cookieSamesite from "./cookie-samesite";
import crlfInjection from "./crlf-injection";
import htaccessDisclosure from "./htaccess-disclosure";
import httpParamPollution from "./http-param-pollution";
import jsonpCallback from "./jsonp-callback";
import ldapInjection from "./ldap-injection";
import log4shell from "./log4shell";
import nosqlInjection from "./nosql-injection";
import prototypePollution from "./prototype-pollution";
import reflectedXssAdvanced from "./reflected-xss-advanced";
import securityHeadersMissing from "./security-headers-missing";
import serverVersionDisclosure from "./server-version-disclosure";
import sqliMssqlError from "./sqli-mssql-error";
import sqliOracleError from "./sqli-oracle-error";
import sqliPostgresError from "./sqli-postgres-error";
import sqliSqliteError from "./sqli-sqlite-error";
import sstiAdvanced from "./ssti-advanced";
import swaggerExposure from "./swagger-exposure";
import { commandInjectionAdvanced, failOpenCheck, insecureDeserialization, pathTraversalAdvanced, ssrfOobCheck, sqliTimeCheck, xxeDetection } from "./_definitions/core";
import richfacesCheck from "./richfaces";
import { httpSmuggling } from "./_definitions/intermediary";
import { graphqlDepthLimit } from "./_definitions/api-parsers";
import { jwtWeakSigning } from "./_definitions/jwt";
import { hostHeaderAdvanced, openRedirectAdvanced } from "./_definitions/redirect-host";
import { apiRateLimiting, bflaVerbAccess, fileUploadExtension, idorPattern, massAssignment } from "./_definitions/authz";
import { clickjackingHeader, corsAdvanced, eolComponents, outdatedServer } from "./_definitions/browser-components";
import { csrfMissing, oauthOidc, sessionLifecycle, storedXssDetection } from "./_definitions/client-identity";
import { apiInventory, businessLogic, webhookSecurity, websocketSecurity } from "./_definitions/protocol-logic";
import { backupFiles, debugPanelDiscovery, sourceMapDisclosure, verboseErrorDisclosure } from "./_definitions/disclosure";
import { java4shellDetection, nginx2rootDetection } from "./_definitions/critical-cve";
import { rceRecon, spring4shell, spring4shellJspProof, spring4shellPassive, text4shell } from "./_definitions/rce-engine";
import { jsfDeserActiveTriage, jsfDeserDnsProof, jsfDeserRceProof } from "./_definitions/jsf-deser";

export const Checks = {
  BACKUP_FILES: "backup-files",
  CACHE_POISONING: "cache-poisoning",
  COOKIE_SAMESITE: "cookie-samesite",
  CORS_ADVANCED: "cors-advanced",
  CRLF_INJECTION: "crlf-injection",
  CSRF_MISSING: "csrf-missing",
  DEBUG_PANEL_DISCOVERY: "debug-panel-discovery",
  FILE_UPLOAD_EXTENSION: "file-upload-extension",
  HOST_HEADER_ADVANCED: "host-header-advanced",
  HTACCESS_DISCLOSURE: "htaccess-disclosure",
  HTTP_PARAM_POLLUTION: "http-param-pollution",
  IDOR_PATTERN: "idor-pattern",
  INSECURE_DESERIALIZATION: "insecure-deserialization",
  SERIALIZED_DATA_MARKER: "serialized-data-marker",
  JAVA_DESER_WATCH: "java-deser-watch",
  JAVA4SHELL_EXPOSURE: "java4shell-exposure",
  JSONP_CALLBACK: "jsonp-callback",
  JWT_WEAK_SIGNING: "jwt-weak-signing",
  LDAP_INJECTION: "ldap-injection",
  LOG4SHELL: "log4shell",
  NOSQL_INJECTION: "nosql-injection",
  OPEN_REDIRECT_ADVANCED: "open-redirect-advanced",
  PROTOTYPE_POLLUTION: "prototype-pollution",
  REFLECTED_XSS_ADVANCED: "reflected-xss-advanced",
  SECURITY_HEADERS_MISSING: "security-headers-missing",
  SERVER_VERSION_DISCLOSURE: "server-version-disclosure",
  MSSQL_ERROR_BASED_SQLI: "mssql-error-based-sqli",
  ORACLE_ERROR_BASED_SQLI: "oracle-error-based-sqli",
  POSTGRES_ERROR_BASED_SQLI: "postgres-error-based-sqli",
  SQLITE_ERROR_BASED_SQLI: "sqlite-error-based-sqli",
  SSTI_ADVANCED: "ssti-advanced",
  SWAGGER_EXPOSURE: "swagger-exposure",
  CLICKJACKING_HEADER: "clickjacking-header",
  CONTENT_DISCOVERY: "content-discovery",
  COOKIE_HTTPONLY_FLAG: "cookie-httponly-flag",
  COOKIE_SECURE_FLAG: "cookie-secure-flag",
  CSP_EVALUATION: "csp-evaluation",
  DIRECTORY_LISTING: "directory-listing",
  EOL_COMPONENTS: "eol-components",
  EMAIL_HEADER_INJECTION: "email-header-injection",
  EXCESSIVE_DATA_EXPOSURE: "excessive-data-exposure",
  FORM_LINK_ATTACK: "form-link-attack",
  OUTDATED_SERVER: "outdated-server",
  GRAPHQL_FIELD_SUGGESTION: "graphql-field-suggestion",
  MIXED_CONTENT: "mixed-content",
  SECRETS_DISCLOSURE: "secrets-disclosure",
  SENSITIVE_DATA_IN_URL: "sensitive-data-in-url",
  SENSITIVE_DISCOVERER: "sensitive-discoverer",
  BOOLEAN_BLIND_SQLI: "boolean-blind-sqli",
  SSI_INJECTION: "ssi-injection",
  SUBDOMAIN_TAKEOVER_DNS: "subdomain-takeover-dns",
  UNAUTH_API_ACCESS: "unauth-api-access",
  VERBOSE_ERROR_DISCLOSURE: "verbose-error-disclosure",
  XPATH_INJECTION: "xpath-injection",
  SSRF_DETECTION: "ssrf-detection",
  XXE_DETECTION: "xxe-detection",
  TIME_BASED_MULTI_SQLI: "time-based-multi-sqli",
  COMMAND_INJECTION_ADVANCED: "command-injection-advanced",
  PATH_TRAVERSAL_ADVANCED: "path-traversal-advanced",
  FAIL_OPEN: "fail-open",
  RICHFACES_DESERIALIZATION: "richfaces-deserialization",
  HTTP_SMUGGLING: "http-smuggling",
  GRAPHQL_DEPTH_LIMIT: "graphql-depth-limit",
  MASS_ASSIGNMENT: "mass-assignment",
  BFLA_VERB_ACCESS: "bfla-verb-access",
  API_RATE_LIMITING: "api-rate-limiting",
  OAUTH_OIDC: "oauth-oidc",
  SESSION_LIFECYCLE: "session-lifecycle",
  WEBSOCKET_SECURITY: "websocket-security",
  BUSINESS_LOGIC: "business-logic",
  API_INVENTORY: "api-inventory",
  WEBHOOK_SECURITY: "webhook-security",
  SOURCE_MAP_DISCLOSURE: "source-map-disclosure",
  JAVA4SHELL_DETECTION: "java4shell-detection",
  NGINX2ROOT_DETECTION: "nginx2root-detection",
  TEXT4SHELL: "text4shell",
  SPRING4SHELL: "spring4shell",
  SPRING4SHELL_PASSIVE: "spring4shell-passive",
  SPRING4SHELL_JSP_PROOF: "spring4shell-jsp-proof",
  JSF_DESER_ACTIVE_TRIAGE: "jsf-deser-active-triage",
  JSF_DESER_DNS_PROOF: "jsf-deser-dns-proof",
  JSF_DESER_RCE_PROOF: "jsf-deser-rce-proof",
  RCE_RECON: "rce-recon",
} as const;

export const checks = [
  contentDiscovery,
  cookieHttponlyFlag,
  cookieSecureFlag,
  cspEvaluation,
  directoryListing,
  emailHeaderInjection,
  excessiveDataExposure,
  formLinkAttack,
  graphqlFieldSuggestion,
  mixedContent,
  secretsDisclosure,
  sensitiveDataInUrl,
  sensitiveDiscoverer,
  serializedDataMarker,
  javaDeserWatch,
  java4shellExposure,
  sqliBooleanBlind,
  ssiInjection,
  subdomainTakeoverDns,
  unauthApiAccess,
  xpathInjection,
  cachePoisoning,
  cookieSamesite,
  crlfInjection,
  htaccessDisclosure,
  httpParamPollution,
  idorPattern,
  jsonpCallback,
  ldapInjection,
  log4shell,
  nosqlInjection,
  prototypePollution,
  reflectedXssAdvanced,
  securityHeadersMissing,
  serverVersionDisclosure,
  sqliMssqlError,
  sqliOracleError,
  sqliPostgresError,
  sqliSqliteError,
  sstiAdvanced,
  swaggerExposure,
  ssrfOobCheck,
  xxeDetection,
  sqliTimeCheck,
  commandInjectionAdvanced,
  insecureDeserialization,
  pathTraversalAdvanced,
  failOpenCheck,
  richfacesCheck,
  httpSmuggling,
  graphqlDepthLimit,
  jwtWeakSigning,
  openRedirectAdvanced,
  hostHeaderAdvanced,
  massAssignment,
  bflaVerbAccess,
  apiRateLimiting,
  fileUploadExtension,
  corsAdvanced,
  clickjackingHeader,
  outdatedServer,
  eolComponents,
  csrfMissing,
  storedXssDetection,
  oauthOidc,
  sessionLifecycle,
  websocketSecurity,
  businessLogic,
  apiInventory,
  webhookSecurity,
  backupFiles,
  debugPanelDiscovery,
  verboseErrorDisclosure,
  sourceMapDisclosure,
  java4shellDetection,
  nginx2rootDetection,
  text4shell,
  spring4shell,
  spring4shellPassive,
  spring4shellJspProof,
  jsfDeserActiveTriage,
  jsfDeserDnsProof,
  jsfDeserRceProof,
  rceRecon,
] as const;
