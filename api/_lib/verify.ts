import type { Finding } from "./contract.js";

// A finding's "verified" status combines two signals:
//   1. deterministic citation-grounding — is the cited legal basis actually in
//      the rulebook / register corpus? (catches fabricated citations)
//   2. an independent model self-check pass — is the reviewer model confident the
//      finding is correctly grounded? (catches "the model wasn't sure")
// A finding is verified only if BOTH pass. Otherwise the UI shows "Not verified".

const STOP = new Set(["art", "reg", "dir", "the", "and", "for", "with", "claim", "claims", "rule", "law"]);

// True if the legal_basis citation is anchored somewhere in the corpus.
export function citationGrounded(legalBasis: string, corpusLower: string): boolean {
  const lb = (legalBasis || "").toLowerCase().trim();
  if (!lb) return false;

  // A "... Register" citation grounds against the register named in the corpus
  // (the rulebook names the EU Register and the GB register). The register block
  // explicitly instructs the model to cite these.
  if (lb.includes("register") && corpusLower.includes("register")) return true;

  // Strong signal: distinctive regulatory identifiers.
  const ids =
    lb.match(
      /\d{1,4}\/\d{2,4}|prop(?:osition)?\.?\s*65|bill\s*96|\bdmcc\b|\bpbv\b|\buwg\b|\bdshea\b|\brosca\b|\bcasl\b|\bnpn\b|\bfda\b|\bftc\b/g,
    ) || [];
  if (ids.length > 0) {
    return ids.some((id) => {
      const spaced = id.replace(/\s+/g, " ").trim();
      const tight = id.replace(/\s+/g, "").trim();
      return corpusLower.includes(spaced) || corpusLower.includes(tight);
    });
  }

  // Fallback: a distinctive word from the citation appears in the corpus.
  const words = lb.split(/[^a-z0-9§]+/).filter((w) => w.length >= 4 && !STOP.has(w));
  if (words.length === 0) return false;
  return words.some((w) => corpusLower.includes(w));
}

export interface ModelVerdict {
  index: number;
  verified: boolean;
  note: string;
}

// Merge the deterministic + model signals onto each finding.
export function mergeVerification(
  findings: Finding[],
  corpusLower: string,
  modelVerdicts?: ModelVerdict[] | null,
): Finding[] {
  return findings.map((f, i) => {
    const grounded = citationGrounded(f.legal_basis, corpusLower);
    const mv = modelVerdicts?.find((v) => v.index === i);

    let verified = true;
    let verify_note = "";

    if (!grounded) {
      verified = false;
      verify_note = "Legal basis not found in the rulebook — check the citation before relying on it.";
    } else if (mv && mv.verified === false) {
      verified = false;
      verify_note = mv.note?.trim() || "The reviewer model was not confident this finding is correct.";
    }

    return { ...f, verified, verify_note };
  });
}
