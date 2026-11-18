export type AdvisoryAssessment = {
  status: "unconfirmed" | "not-applicable";
  cves: string[];
  summary: string;
};

type Advisory = {
  component: string;
  cve: string;
  ranges: Array<{ introduced: string; lastAffected: string }>;
};

const ADVISORIES: Advisory[] = [
  { component: "richfaces", cve: "CVE-2013-2165", ranges: [{ introduced: "3.1.0", lastAffected: "3.3.3" }, { introduced: "4.0.0", lastAffected: "4.3.2" }] },
  { component: "richfaces", cve: "CVE-2018-12533", ranges: [{ introduced: "3.1.0", lastAffected: "3.3.4" }] },
  { component: "richfaces", cve: "CVE-2018-14667", ranges: [{ introduced: "3.1.0", lastAffected: "3.3.4" }] },
  { component: "richfaces", cve: "CVE-2018-12532", ranges: [{ introduced: "4.5.3", lastAffected: "4.5.17" }] },
];

export function versionParts(version: string): number[] {
  return version.replace(/^[a-z]+/i, "").split(/[.-]/).map((part) => Number.parseInt(part, 10)).filter(Number.isFinite);
}

export function compareVersions(left: string, right: string): number {
  const a = versionParts(left);
  const b = versionParts(right);
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

export function correlateAdvisory(component: string, version: string, _config: Record<string, unknown>): AdvisoryAssessment {
  const cves = ADVISORIES
    .filter((advisory) => advisory.component === component.toLowerCase())
    .filter((advisory) => advisory.ranges.some((range) => compareVersions(version, range.introduced) >= 0 && compareVersions(version, range.lastAffected) <= 0))
    .map((advisory) => advisory.cve);
  if (cves.length === 0) return { status: "not-applicable", cves: [], summary: "No known affected range matches the exact component/version." };
  return {
    status: "unconfirmed",
    cves,
    summary: "The exact version is within a documented affected range. Configuration, backports and preconditions still require validation.",
  };
}
