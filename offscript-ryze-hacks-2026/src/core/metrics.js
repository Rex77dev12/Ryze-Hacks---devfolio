// B = baseline score, P = practice score (latest practice attempt),
// T = transfer score. Differences are shown signed and are descriptive only:
// one learner, one session, no control group, so no causal claim is made.
export function metrics({ baseline = null, practice = null, transfer = null }) {
  const diff = (a, b) => (a == null || b == null ? null : a - b);
  return {
    B: baseline,
    P: practice,
    T: transfer,
    transferMinusBaseline: diff(transfer, baseline),
    practiceMinusTransfer: diff(practice, transfer),
    note: 'Single-session scores from one learner. Differences describe this session only and do not show cause.',
  };
}

export function formatSigned(n) {
  if (n == null) return 'not yet measured';
  if (n > 0) return `+${n}`;
  return String(n); // 0 or negative keeps its sign
}
